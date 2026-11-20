// src/screens/admin/DashboardScreen.tsx
// Phân quyền: admin không thấy tài chính và các nút Hợp đồng / Hóa đơn / Thống kê

import React, { useEffect, useState } from 'react';
import {
    View, Text, ScrollView, StyleSheet,
    TouchableOpacity, ActivityIndicator, RefreshControl,
} from 'react-native';
import {
    collection, query, where, getDocs, limit,
} from 'firebase/firestore';
import { format } from 'date-fns';
import { vi } from 'date-fns/locale';

import { db } from '../../config/firebase';
import { useAppSelector } from '../../store';
import { COLLECTIONS, APP_COLORS, FONTS } from '../../config/constants';
import { usePermission } from '../../hooks/usePermission';
import { Feature } from '../../config/permissions';

interface DashboardData {
    totalRooms: number; rentedRooms: number; vacantRooms: number; maintenanceRooms: number;
    occupancyRate: number; monthRevenue: number; collectedCount: number;
    pendingCount: number; overdueCount: number; overdueAmount: number;
    pendingIncidents: number; inProgressIncidents: number; resolvedThisMonth: number;
    totalTenants: number;
    recentPayments: { amount: number; time: string }[];
    recentIncidents: { title: string; severity: string; time: string }[];
}

const BUILDING_ID = 'building_default';
const CURRENT_MONTH = format(new Date(), 'yyyy-MM');

// feature: quyền cần có để thấy nút (không khai báo = ai cũng thấy)
const QUICK_ACTIONS: { icon: string; label: string; screen: string; feature?: Feature }[] = [
    { icon: '🚪', label: 'Phòng', screen: 'RoomList', feature: 'rooms' },
    { icon: '👥', label: 'Người thuê', screen: 'Tenants', feature: 'tenants' },
    { icon: '📋', label: 'Hợp đồng', screen: 'ContractList', feature: 'contracts' },
    { icon: '💳', label: 'Hóa đơn', screen: 'Invoices', feature: 'invoices' },
    { icon: '⚙️', label: 'Dịch vụ', screen: 'Services', feature: 'services' },
    { icon: '🔧', label: 'Sự cố', screen: 'Incidents', feature: 'incidents' },
    { icon: '📊', label: 'Thống kê', screen: 'Statistics', feature: 'statistics' },
    { icon: '💬', label: 'Chat', screen: 'ChatList', feature: 'chat' },
    { icon: '⭐', label: 'Đánh giá', screen: 'FeedbackManage', feature: 'feedback' },
    { icon: '🤖', label: 'AI Chat', screen: 'AIChat' },
];

const ROLE_LABEL: Record<string, string> = { owner: 'Chủ trọ', admin: 'Quản lý' };

const SEV_COLOR: Record<string, string> = {
    critical: '#DC2626', high: '#F97316', medium: '#D97706', low: '#16A34A',
};

export default function DashboardScreen({ navigation }: any) {
    const { user } = useAppSelector((s) => s.auth);
    const { can, role } = usePermission();
    const canFinance = can('invoices');   // chỉ chủ trọ xem được tiền bạc

    const [data, setData] = useState<DashboardData | null>(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    useEffect(() => { loadDashboard(); }, []);

    const loadDashboard = async () => {
        try {
            const roomsSnap = await getDocs(query(
                collection(db, COLLECTIONS.ROOMS), where('buildingId', '==', BUILDING_ID)
            ));
            const rooms = roomsSnap.docs.map((d) => d.data());

            // Hóa đơn: chỉ tải khi có quyền
            let invoices: any[] = [];
            if (canFinance) {
                const invSnap = await getDocs(query(
                    collection(db, COLLECTIONS.INVOICES),
                    where('buildingId', '==', BUILDING_ID),
                    where('month', '==', CURRENT_MONTH)
                ));
                invoices = invSnap.docs.map((d) => d.data());
            }
            const paidInvs = invoices.filter((i) => i.status === 'paid');
            const overdueInvs = invoices.filter((i) => i.status === 'overdue');

            const incSnap = await getDocs(query(collection(db, COLLECTIONS.INCIDENTS)));
            const incidents = incSnap.docs.map((d) => d.data());

            // Giao dịch gần đây: chỉ tải khi có quyền
            let recentPayments: { amount: number; time: string }[] = [];
            if (canFinance) {
                try {
                    const paySnap = await getDocs(query(collection(db, COLLECTIONS.PAYMENTS), limit(10)));
                    recentPayments = paySnap.docs
                        .map((d) => {
                            const p = d.data();
                            return { amount: (p.amount ?? 0) as number, createdAt: p.createdAt, _t: (p.createdAt?.toMillis?.() ?? 0) as number };
                        })
                        .sort((a, b) => b._t - a._t)
                        .slice(0, 4)
                        .map((p) => ({
                            amount: p.amount,
                            time: p.createdAt?.toDate ? format(p.createdAt.toDate(), 'HH:mm · dd/MM') : '',
                        }));
                } catch (_) { }
            }

            let recentIncidents: { title: string; severity: string; time: string }[] = [];
            try {
                const riSnap = await getDocs(query(collection(db, COLLECTIONS.INCIDENTS), limit(10)));
                recentIncidents = riSnap.docs
                    .map((d) => {
                        const i = d.data();
                        return { title: (i.title ?? 'Sự cố') as string, severity: (i.severity ?? 'low') as string, createdAt: i.createdAt, _t: (i.createdAt?.toMillis?.() ?? 0) as number };
                    })
                    .sort((a, b) => b._t - a._t)
                    .slice(0, 4)
                    .map((i) => ({
                        title: i.title,
                        severity: i.severity,
                        time: i.createdAt?.toDate ? format(i.createdAt.toDate(), 'HH:mm · dd/MM') : '',
                    }));
            } catch (_) { }

            const tenantSnap = await getDocs(query(
                collection(db, COLLECTIONS.TENANTS),
                where('buildingId', '==', BUILDING_ID),
                where('status', '==', 'active')
            ));

            const rented = rooms.filter((r) => r.status === 'rented').length;
            const vacant = rooms.filter((r) => r.status === 'available').length;
            const maintenance = rooms.filter((r) => r.status === 'maintenance').length;

            setData({
                totalRooms: rooms.length, rentedRooms: rented,
                vacantRooms: vacant, maintenanceRooms: maintenance,
                occupancyRate: rooms.length ? Math.round((rented / rooms.length) * 100) : 0,
                monthRevenue: paidInvs.reduce((s, i) => s + (i.totalAmount ?? 0), 0),
                collectedCount: paidInvs.length,
                pendingCount: invoices.filter((i) => i.status === 'unpaid').length,
                overdueCount: overdueInvs.length,
                overdueAmount: overdueInvs.reduce((s, i) => s + (i.remainingAmount ?? 0), 0),
                pendingIncidents: incidents.filter((i) => i.status === 'pending').length,
                inProgressIncidents: incidents.filter((i) => i.status === 'in_progress').length,
                resolvedThisMonth: incidents.filter((i) => i.status === 'resolved').length,
                totalTenants: tenantSnap.size,
                recentPayments, recentIncidents,
            });
        } catch (e) {
            console.error('Dashboard:', e);
            setData({
                totalRooms: 0, rentedRooms: 0, vacantRooms: 0, maintenanceRooms: 0,
                occupancyRate: 0, monthRevenue: 0, collectedCount: 0,
                pendingCount: 0, overdueCount: 0, overdueAmount: 0,
                pendingIncidents: 0, inProgressIncidents: 0, resolvedThisMonth: 0,
                totalTenants: 0, recentPayments: [], recentIncidents: [],
            });
        } finally { setLoading(false); setRefreshing(false); }
    };

    if (loading || !data) return (
        <View style={styles.loadCenter}>
            <ActivityIndicator size="large" color={APP_COLORS.primary} />
            <Text style={styles.loadText}>Đang tải...</Text>
        </View>
    );

    const d = data;
    const rev = d.monthRevenue >= 1_000_000
        ? `${(d.monthRevenue / 1_000_000).toFixed(1)}M₫`
        : `${d.monthRevenue.toLocaleString('vi-VN')}₫`;

    const visibleActions = QUICK_ACTIONS.filter((a) => !a.feature || can(a.feature));

    return (
        <ScrollView
            style={styles.root}
            contentContainerStyle={styles.content}
            showsVerticalScrollIndicator={false}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadDashboard(); }} tintColor={APP_COLORS.primary} />}
        >
            {/* Header */}
            <View style={styles.header}>
                <View>
                    <Text style={styles.greeting}>
                        {format(new Date(), 'EEEE', { locale: vi }).replace(/^\w/, c => c.toUpperCase())}
                    </Text>
                    <Text style={styles.helloText}>
                        Chào, {user?.displayName?.split(' ').pop()}
                    </Text>
                    <View style={styles.roleTag}>
                        <Text style={styles.roleTagText}>{ROLE_LABEL[role ?? ''] ?? ''}</Text>
                    </View>
                </View>
                <TouchableOpacity
                    style={styles.notiBell}
                    onPress={() => navigation.navigate('Notifications')}
                >
                    <Text style={{ fontSize: 20 }}>🔔</Text>
                </TouchableOpacity>
            </View>

            {/* Occupancy banner */}
            <View style={styles.banner}>
                <View style={styles.bannerLeft}>
                    <Text style={styles.bannerLabel}>Lấp đầy tháng {format(new Date(), 'MM/yyyy')}</Text>
                    <Text style={styles.bannerRate}>{d.occupancyRate}%</Text>
                    <Text style={styles.bannerSub}>{d.rentedRooms}/{d.totalRooms} phòng đang cho thuê</Text>
                </View>
                <View style={styles.bannerRight}>
                    <StatPill label="Trống" value={d.vacantRooms} color="#16A34A" />
                    <StatPill label="Bảo trì" value={d.maintenanceRooms} color="#D97706" />
                    <StatPill label="Người thuê" value={d.totalTenants} color="#2563EB" />
                </View>
            </View>

            {/* Tài chính — chỉ chủ trọ */}
            {canFinance && (
                <>
                    <SectionHeader title="Tài chính" sub={format(new Date(), 'MM/yyyy')} />
                    <View style={styles.finRow}>
                        <View style={[styles.finCard, styles.finCardMain]}>
                            <Text style={styles.finLabel}>Đã thu</Text>
                            <Text style={styles.finAmt}>{rev}</Text>
                            <Text style={styles.finSub}>{d.collectedCount} hóa đơn</Text>
                        </View>
                        <View style={styles.finCol}>
                            <View style={[styles.finCard, styles.finCardSm, { borderLeftColor: '#2563EB' }]}>
                                <Text style={styles.finSmLabel}>Chờ thu</Text>
                                <Text style={[styles.finSmVal, { color: '#2563EB' }]}>{d.pendingCount}</Text>
                            </View>
                            <View style={[styles.finCard, styles.finCardSm, { borderLeftColor: '#DC2626' }]}>
                                <Text style={styles.finSmLabel}>Quá hạn</Text>
                                <Text style={[styles.finSmVal, { color: '#DC2626' }]}>{d.overdueCount}</Text>
                            </View>
                        </View>
                    </View>

                    {d.overdueCount > 0 && (
                        <TouchableOpacity style={styles.alertBar} onPress={() => navigation.navigate('Invoices')}>
                            <Text style={styles.alertDot} />
                            <Text style={styles.alertText}>
                                {d.overdueCount} hóa đơn quá hạn — {d.overdueAmount >= 1_000_000
                                    ? `${(d.overdueAmount / 1_000_000).toFixed(1)}M₫`
                                    : `${d.overdueAmount.toLocaleString('vi-VN')}₫`}
                            </Text>
                            <Text style={styles.alertLink}>Xem →</Text>
                        </TouchableOpacity>
                    )}
                </>
            )}

            {/* Sự cố */}
            <SectionHeader title="Sự cố" />
            <View style={styles.incRow}>
                <IncCard label="Chờ xử lý" value={d.pendingIncidents} color="#DC2626" />
                <IncCard label="Đang xử lý" value={d.inProgressIncidents} color="#D97706" />
                <IncCard label="Đã xong" value={d.resolvedThisMonth} color="#16A34A" />
            </View>

            {/* Quick actions — lọc theo quyền */}
            <SectionHeader title="Truy cập nhanh" />
            <View style={styles.quickGrid}>
                {visibleActions.map((a) => (
                    <TouchableOpacity
                        key={a.label}
                        style={styles.quickItem}
                        onPress={() => navigation.navigate(a.screen)}
                        activeOpacity={0.7}
                    >
                        <Text style={styles.quickIcon}>{a.icon}</Text>
                        <Text style={styles.quickLabel}>{a.label}</Text>
                    </TouchableOpacity>
                ))}
            </View>

            {/* Giao dịch gần đây — chỉ chủ trọ */}
            {canFinance && d.recentPayments.length > 0 && (
                <>
                    <SectionHeader title="Giao dịch gần đây" />
                    <View style={styles.listCard}>
                        {d.recentPayments.map((p, i) => (
                            <View key={i} style={[styles.listRow, i > 0 && styles.listBorder]}>
                                <View style={[styles.listDot, { backgroundColor: '#16A34A' }]} />
                                <Text style={styles.listMain}>{p.amount.toLocaleString('vi-VN')}₫</Text>
                                <Text style={styles.listTime}>{p.time}</Text>
                            </View>
                        ))}
                    </View>
                </>
            )}

            {/* Sự cố gần đây */}
            {d.recentIncidents.length > 0 && (
                <>
                    <SectionHeader title="Sự cố gần đây" />
                    <View style={styles.listCard}>
                        {d.recentIncidents.map((inc, i) => {
                            const col = SEV_COLOR[inc.severity] ?? '#6B7280';
                            return (
                                <View key={i} style={[styles.listRow, i > 0 && styles.listBorder]}>
                                    <View style={[styles.listDot, { backgroundColor: col }]} />
                                    <Text style={styles.listMain} numberOfLines={1}>{inc.title}</Text>
                                    <Text style={styles.listTime}>{inc.time}</Text>
                                </View>
                            );
                        })}
                    </View>
                </>
            )}

            <View style={{ height: 24 }} />
        </ScrollView>
    );
}

function SectionHeader({ title, sub }: { title: string; sub?: string }) {
    return (
        <View style={sh.row}>
            <Text style={sh.title}>{title}</Text>
            {sub && <Text style={sh.sub}>{sub}</Text>}
        </View>
    );
}
const sh = StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'baseline', gap: 8, paddingHorizontal: 16, marginBottom: 10, marginTop: 4 },
    title: { fontSize: 16, fontFamily: FONTS.bold, color: '#1A2340' },
    sub: { fontSize: 13, color: APP_COLORS.textMuted, fontFamily: FONTS.regular },
});

function StatPill({ label, value, color }: { label: string; value: number; color: string }) {
    return (
        <View style={[sp.pill, { borderLeftColor: color }]}>
            <Text style={[sp.val, { color }]}>{value}</Text>
            <Text style={sp.lbl}>{label}</Text>
        </View>
    );
}
const sp = StyleSheet.create({
    pill: { backgroundColor: '#fff', borderRadius: 10, borderLeftWidth: 3, paddingHorizontal: 12, paddingVertical: 8, flex: 1 },
    val: { fontSize: 18, fontFamily: FONTS.bold },
    lbl: { fontSize: 11, color: APP_COLORS.textMuted, marginTop: 1 },
});

function IncCard({ label, value, color }: { label: string; value: number; color: string }) {
    return (
        <View style={[ic.card, { borderTopColor: color }]}>
            <Text style={[ic.val, { color }]}>{value}</Text>
            <Text style={ic.lbl}>{label}</Text>
        </View>
    );
}
const ic = StyleSheet.create({
    card: { flex: 1, backgroundColor: '#fff', borderRadius: 12, borderTopWidth: 3, padding: 14, alignItems: 'center' },
    val: { fontSize: 26, fontFamily: FONTS.bold, marginBottom: 4 },
    lbl: { fontSize: 11, color: APP_COLORS.textMuted, textAlign: 'center' },
});

const styles = StyleSheet.create({
    root: { flex: 1, backgroundColor: '#F4F6FB' },
    content: { paddingBottom: 40 },
    loadCenter: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 10 },
    loadText: { fontSize: 14, color: APP_COLORS.textMuted, fontFamily: FONTS.regular },

    header: {
        flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
        backgroundColor: APP_COLORS.primary,
        paddingHorizontal: 20, paddingTop: 56, paddingBottom: 24,
    },
    greeting: { fontSize: 13, color: 'rgba(255,255,255,0.75)', fontFamily: FONTS.regular, textTransform: 'capitalize' },
    helloText: { fontSize: 20, fontFamily: FONTS.bold, color: '#fff', marginTop: 2 },
    roleTag: { alignSelf: 'flex-start', backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2, marginTop: 6 },
    roleTagText: { fontSize: 11, color: '#fff', fontFamily: FONTS.semiBold },
    notiBell: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.15)', justifyContent: 'center', alignItems: 'center' },

    banner: {
        backgroundColor: '#fff', marginHorizontal: 16, marginTop: -14,
        borderRadius: 16, padding: 18,
        flexDirection: 'row', gap: 16,
        marginBottom: 24,
        borderWidth: 1, borderColor: '#E8ECF4',
    },
    bannerLeft: { flex: 1 },
    bannerLabel: { fontSize: 12, color: APP_COLORS.textMuted, fontFamily: FONTS.regular },
    bannerRate: { fontSize: 40, fontFamily: FONTS.bold, color: APP_COLORS.primary, lineHeight: 48 },
    bannerSub: { fontSize: 12, color: APP_COLORS.textMuted, fontFamily: FONTS.regular },
    bannerRight: { gap: 8, justifyContent: 'center', width: 110 },

    finRow: { flexDirection: 'row', paddingHorizontal: 16, gap: 10, marginBottom: 10 },
    finCard: { backgroundColor: '#fff', borderRadius: 14, padding: 16, borderWidth: 1, borderColor: '#E8ECF4' },
    finCardMain: { flex: 1.4, borderLeftWidth: 4, borderLeftColor: APP_COLORS.success },
    finLabel: { fontSize: 12, color: APP_COLORS.textMuted, fontFamily: FONTS.regular, marginBottom: 4 },
    finAmt: { fontSize: 24, fontFamily: FONTS.bold, color: '#1A2340' },
    finSub: { fontSize: 12, color: APP_COLORS.textMuted, marginTop: 4, fontFamily: FONTS.regular },
    finCol: { flex: 1, gap: 10 },
    finCardSm: { flex: 1, borderLeftWidth: 3 },
    finSmLabel: { fontSize: 11, color: APP_COLORS.textMuted, fontFamily: FONTS.regular },
    finSmVal: { fontSize: 22, fontFamily: FONTS.bold, marginTop: 2 },

    alertBar: {
        flexDirection: 'row', alignItems: 'center', gap: 8,
        backgroundColor: '#FEF2F2', marginHorizontal: 16,
        borderRadius: 10, paddingHorizontal: 14, paddingVertical: 11,
        marginBottom: 20, borderWidth: 1, borderColor: '#FECACA',
    },
    alertDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#DC2626' } as any,
    alertText: { flex: 1, fontSize: 13, color: '#991B1B', fontFamily: FONTS.medium },
    alertLink: { fontSize: 13, color: '#DC2626', fontFamily: FONTS.semiBold },

    incRow: { flexDirection: 'row', paddingHorizontal: 16, gap: 10, marginBottom: 20 },

    quickGrid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 12, gap: 8, marginBottom: 20 },
    quickItem: {
        width: '18%', minWidth: 60,
        backgroundColor: '#fff', borderRadius: 14,
        paddingVertical: 12, alignItems: 'center', gap: 5,
        borderWidth: 1, borderColor: '#E8ECF4',
    },
    quickIcon: { fontSize: 22 },
    quickLabel: { fontSize: 10, fontFamily: FONTS.medium, color: '#3D4A5C', textAlign: 'center' },

    listCard: { backgroundColor: '#fff', marginHorizontal: 16, borderRadius: 14, overflow: 'hidden', borderWidth: 1, borderColor: '#E8ECF4', marginBottom: 16 },
    listRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 13, gap: 10 },
    listBorder: { borderTopWidth: 1, borderTopColor: '#F3F4F6' },
    listDot: { width: 8, height: 8, borderRadius: 4 },
    listMain: { flex: 1, fontSize: 14, fontFamily: FONTS.medium, color: '#1A2340' },
    listTime: { fontSize: 12, color: APP_COLORS.textMuted, fontFamily: FONTS.regular },
});