// src/screens/admin/stats/StatisticsScreen.tsx
// FIX: Bỏ orderBy + thêm đầy đủ theo interface Report

import React, { useEffect, useState } from 'react';
import {
    View, Text, ScrollView, StyleSheet,
    TouchableOpacity, ActivityIndicator, RefreshControl,
} from 'react-native';
import {
    collection, query, where, getDocs,
} from 'firebase/firestore';
import { format, subMonths } from 'date-fns';
import { vi } from 'date-fns/locale';

import { db } from '../../../config/firebase';
import { COLLECTIONS, APP_COLORS, FONTS } from '../../../config/constants';

const BUILDING_ID = 'building_default';

interface Stats {
    // Phòng
    totalRooms: number;
    occupiedRooms: number;
    vacantRooms: number;
    maintenanceRooms: number;
    occupancyRate: number;
    // Người thuê
    totalTenants: number;
    newContracts: number;
    terminatedContracts: number;
    // Tài chính
    totalRevenue: number;
    totalExpense: number;
    netIncome: number;
    monthRevenue: number;
    totalInvoices: number;
    paidInvoices: number;
    unpaidInvoices: number;
    overdueInvoices: number;
    overdueAmount: number;
    // Sự cố
    totalIncidents: number;
    pendingIncidents: number;
    resolvedIncidents: number;
    // Biểu đồ
    monthlyRevenues: { month: string; revenue: number; paid: number; unpaid: number }[];
}

const TYPE_TABS = [
    { key: 'monthly', label: 'Tháng' },
    { key: 'quarterly', label: 'Quý' },
    { key: 'yearly', label: 'Năm' },
];

export default function StatisticsScreen({ navigation }: any) {
    const [stats, setStats] = useState<Stats | null>(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [activeMonth, setActiveMonth] = useState(format(new Date(), 'yyyy-MM'));
    const [reportType, setReportType] = useState<'monthly' | 'quarterly' | 'yearly'>('monthly');

    useEffect(() => { loadStats(); }, [activeMonth]);

    const loadStats = async () => {
        setLoading(true);
        try {
            // Phòng
            const roomsSnap = await getDocs(query(
                collection(db, COLLECTIONS.ROOMS),
                where('buildingId', '==', BUILDING_ID)
            ));
            const rooms = roomsSnap.docs.map((d) => d.data());
            const occupied = rooms.filter((r) => r.status === 'rented').length;
            const maintenance = rooms.filter((r) => r.status === 'maintenance').length;

            // Hóa đơn tháng hiện tại
            const invSnap = await getDocs(query(
                collection(db, COLLECTIONS.INVOICES),
                where('buildingId', '==', BUILDING_ID),
                where('month', '==', activeMonth)
            ));
            const invoices = invSnap.docs.map((d) => d.data());
            const paidInvs = invoices.filter((i) => i.status === 'paid');
            const monthRev = paidInvs.reduce((s, i) => s + (i.totalAmount ?? 0), 0);
            const overdueInvs = invoices.filter((i) => i.status === 'overdue');

            // Hợp đồng
            const contractSnap = await getDocs(query(
                collection(db, COLLECTIONS.CONTRACTS),
                where('buildingId', '==', BUILDING_ID)
            ));
            const contracts = contractSnap.docs.map((d) => d.data());

            // Sự cố
            const incSnap = await getDocs(query(
                collection(db, COLLECTIONS.INCIDENTS)
            ));
            const incidents = incSnap.docs.map((d) => d.data());

            // Doanh thu 6 tháng gần nhất — FIX: bỏ orderBy
            const monthlyRevenues: Stats['monthlyRevenues'] = [];
            for (let i = 5; i >= 0; i--) {
                const m = format(subMonths(new Date(), i), 'yyyy-MM');
                const snap = await getDocs(query(
                    collection(db, COLLECTIONS.INVOICES),
                    where('buildingId', '==', BUILDING_ID),
                    where('month', '==', m)
                ));
                const docs = snap.docs.map((d) => d.data());
                const rev = docs.filter((d) => d.status === 'paid').reduce((s, d) => s + (d.totalAmount ?? 0), 0);
                const unpaid = docs.filter((d) => d.status === 'unpaid' || d.status === 'overdue').length;
                monthlyRevenues.push({ month: m, revenue: rev, paid: docs.filter((d) => d.status === 'paid').length, unpaid });
            }

            // Tổng doanh thu từ đầu năm
            const totalRevenue = monthlyRevenues.reduce((s, m) => s + m.revenue, 0);

            setStats({
                totalRooms: rooms.length,
                occupiedRooms: occupied,
                vacantRooms: rooms.length - occupied - maintenance,
                maintenanceRooms: maintenance,
                occupancyRate: rooms.length > 0 ? Math.round((occupied / rooms.length) * 100) : 0,
                totalTenants: occupied,
                newContracts: contracts.filter((c) => c.status === 'active').length,
                terminatedContracts: contracts.filter((c) => c.status === 'terminated').length,
                totalRevenue,
                totalExpense: 0,
                netIncome: totalRevenue,
                monthRevenue: monthRev,
                totalInvoices: invoices.length,
                paidInvoices: paidInvs.length,
                unpaidInvoices: invoices.filter((i) => i.status === 'unpaid').length,
                overdueInvoices: overdueInvs.length,
                overdueAmount: overdueInvs.reduce((s, i) => s + (i.remainingAmount ?? 0), 0),
                totalIncidents: incidents.length,
                pendingIncidents: incidents.filter((i) => i.status === 'pending').length,
                resolvedIncidents: incidents.filter((i) => i.status === 'resolved').length,
                monthlyRevenues,
            });
        } catch (e) {
            console.error('Stats error:', e);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    if (loading || !stats) {
        return (
            <View style={styles.loadCenter}>
                <ActivityIndicator size="large" color={APP_COLORS.primary} />
                <Text style={styles.loadText}>Đang tải thống kê...</Text>
            </View>
        );
    }

    const maxRev = Math.max(...stats.monthlyRevenues.map((m) => m.revenue), 1);

    const MetricCard = ({ icon, label, value, sub, color, bg }: any) => (
        <View style={[styles.metricCard, { borderTopColor: color ?? APP_COLORS.primary, backgroundColor: bg ?? '#FFFFFF' }]}>
            <Text style={styles.metricIcon}>{icon}</Text>
            <Text style={[styles.metricVal, { color: color ?? APP_COLORS.text }]}>{value}</Text>
            <Text style={styles.metricLabel}>{label}</Text>
            {sub && <Text style={styles.metricSub}>{sub}</Text>}
        </View>
    );

    const amtFmt = (n: number) => n >= 1_000_000
        ? `${(n / 1_000_000).toFixed(1)}M₫`
        : `${n.toLocaleString('vi-VN')}₫`;

    return (
        <View style={{ flex: 1, backgroundColor: '#F9FAFB' }}>
            {/* Header */}
            <View style={styles.topBar}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
                    <Text style={styles.backBtnText}>←</Text>
                </TouchableOpacity>
                <View>
                    <Text style={styles.title}>📊 Thống kê</Text>
                    <Text style={styles.subtitle}>
                        {format(new Date(activeMonth + '-01'), 'MMMM yyyy', { locale: vi })}
                    </Text>
                </View>
            </View>

            {/* Type tabs */}
            <View style={styles.typeTabs}>
                {TYPE_TABS.map((t) => (
                    <TouchableOpacity
                        key={t.key}
                        style={[styles.typeTab, reportType === t.key && styles.typeTabActive]}
                        onPress={() => setReportType(t.key as any)}
                    >
                        <Text style={[styles.typeTabText, reportType === t.key && styles.typeTabTextActive]}>
                            {t.label}
                        </Text>
                    </TouchableOpacity>
                ))}
            </View>

            <ScrollView
                contentContainerStyle={styles.content}
                showsVerticalScrollIndicator={false}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadStats(); }} tintColor={APP_COLORS.primary} />}
            >
                {/* Tỉ lệ lấp đầy */}
                <View style={styles.occupancyCard}>
                    <View style={styles.occRow}>
                        <View>
                            <Text style={styles.occTitle}>Tỉ lệ lấp đầy</Text>
                            <Text style={styles.occSub}>{stats.occupiedRooms}/{stats.totalRooms} phòng đang thuê</Text>
                        </View>
                        <Text style={styles.occRate}>{stats.occupancyRate}%</Text>
                    </View>
                    <View style={styles.progressBg}>
                        <View style={[styles.progressFill, { width: `${stats.occupancyRate}%` as any }]} />
                    </View>
                    <View style={styles.occChips}>
                        <OccChip label="Đang thuê" count={stats.occupiedRooms} color="#2563EB" />
                        <OccChip label="Trống" count={stats.vacantRooms} color="#16A34A" />
                        <OccChip label="Bảo trì" count={stats.maintenanceRooms} color="#D97706" />
                    </View>
                </View>

                {/* Tài chính */}
                <Text style={styles.sectionLabel}>💰 Tài chính</Text>
                <View style={styles.grid2}>
                    <MetricCard icon="📈" label="DT tháng này" value={amtFmt(stats.monthRevenue)} color="#16A34A" />
                    <MetricCard icon="📦" label="DT 6 tháng" value={amtFmt(stats.totalRevenue)} color="#2563EB" />
                    <MetricCard icon="⚠️" label="Quá hạn" value={String(stats.overdueInvoices)}
                        sub={stats.overdueAmount > 0 ? amtFmt(stats.overdueAmount) : undefined}
                        color={stats.overdueInvoices > 0 ? '#DC2626' : '#16A34A'} />
                    <MetricCard icon="📄" label="HĐ chưa thu" value={String(stats.unpaidInvoices)} color="#D97706" />
                </View>

                {/* Hợp đồng & Người thuê */}
                <Text style={styles.sectionLabel}>👥 Hợp đồng</Text>
                <View style={styles.grid2}>
                    <MetricCard icon="🧑" label="Người thuê" value={String(stats.totalTenants)} color="#7C3AED" />
                    <MetricCard icon="✅" label="HĐ đang active" value={String(stats.newContracts)} color="#16A34A" />
                    <MetricCard icon="❌" label="HĐ đã kết thúc" value={String(stats.terminatedContracts)} color="#6B7280" />
                    <MetricCard icon="📋" label="Tổng HĐ" value={String(stats.newContracts + stats.terminatedContracts)} color="#2563EB" />
                </View>

                {/* Sự cố */}
                <Text style={styles.sectionLabel}>🔧 Sự cố</Text>
                <View style={styles.grid3}>
                    <IncidentBox label="Tổng" value={stats.totalIncidents} color="#6B7280" bg="#F3F4F6" />
                    <IncidentBox label="Chờ xử lý" value={stats.pendingIncidents} color="#DC2626" bg="#FEF2F2" />
                    <IncidentBox label="Đã xong" value={stats.resolvedIncidents} color="#16A34A" bg="#F0FDF4" />
                </View>

                {/* Biểu đồ doanh thu */}
                <View style={styles.chartCard}>
                    <Text style={styles.chartTitle}>Doanh thu 6 tháng gần nhất</Text>
                    <View style={styles.barChart}>
                        {stats.monthlyRevenues.map((m) => {
                            const heightPct = maxRev > 0 ? (m.revenue / maxRev) * 100 : 0;
                            const isActive = m.month === activeMonth;
                            return (
                                <TouchableOpacity
                                    key={m.month}
                                    style={styles.barWrapper}
                                    onPress={() => setActiveMonth(m.month)}
                                >
                                    <Text style={styles.barAmt}>
                                        {m.revenue > 0 ? amtFmt(m.revenue) : ''}
                                    </Text>
                                    <View style={styles.barBg}>
                                        <View style={[
                                            styles.barFill,
                                            { height: `${Math.max(heightPct, 4)}%` as any },
                                            isActive && { backgroundColor: APP_COLORS.primary },
                                        ]} />
                                    </View>
                                    <Text style={[styles.barLabel, isActive && { color: APP_COLORS.primary, fontFamily: FONTS.bold }]}>
                                        {m.month.slice(5)}
                                    </Text>
                                    {m.unpaid > 0 && (
                                        <View style={styles.barBadge}>
                                            <Text style={styles.barBadgeText}>{m.unpaid}</Text>
                                        </View>
                                    )}
                                </TouchableOpacity>
                            );
                        })}
                    </View>
                    <View style={styles.chartLegend}>
                        <LegendDot color={APP_COLORS.primary} label="Tháng đang xem" />
                        <LegendDot color="#93C5FD" label="Các tháng khác" />
                        <LegendDot color="#FCA5A5" label="Số HĐ chưa thu" />
                    </View>
                    <Text style={styles.chartHint}>Nhấn vào cột để xem chi tiết tháng đó</Text>
                </View>

                {/* Chi tiết hóa đơn tháng đang xem */}
                <View style={styles.invoiceDetailCard}>
                    <Text style={styles.chartTitle}>
                        Hóa đơn tháng {activeMonth}
                    </Text>
                    <View style={styles.invRow}>
                        <InvStat label="Tổng" value={stats.totalInvoices} color="#6B7280" />
                        <InvStat label="Đã thu" value={stats.paidInvoices} color="#16A34A" />
                        <InvStat label="Chưa thu" value={stats.unpaidInvoices} color="#2563EB" />
                        <InvStat label="Quá hạn" value={stats.overdueInvoices} color="#DC2626" />
                    </View>
                    {stats.totalInvoices > 0 && (
                        <View style={styles.collectionBar}>
                            <View style={[styles.collectionFill, {
                                width: `${Math.round(stats.paidInvoices / stats.totalInvoices * 100)}%` as any
                            }]} />
                        </View>
                    )}
                    <Text style={styles.collectionText}>
                        Tỉ lệ thu: {stats.totalInvoices > 0
                            ? Math.round(stats.paidInvoices / stats.totalInvoices * 100)
                            : 0}%
                    </Text>
                </View>

            </ScrollView>
        </View>
    );
}

// Sub-components
function OccChip({ label, count, color }: any) {
    return (
        <View style={[ochStyles.chip, { borderColor: color }]}>
            <Text style={[ochStyles.count, { color }]}>{count}</Text>
            <Text style={ochStyles.label}>{label}</Text>
        </View>
    );
}
const ochStyles = StyleSheet.create({
    chip: { flex: 1, alignItems: 'center', borderWidth: 1, borderRadius: 8, paddingVertical: 6 },
    count: { fontSize: 18, fontFamily: FONTS.bold },
    label: { fontSize: 10, color: APP_COLORS.textMuted, marginTop: 1 },
});

function IncidentBox({ label, value, color, bg }: any) {
    return (
        <View style={[incStyles.box, { backgroundColor: bg, borderColor: color + '40' }]}>
            <Text style={[incStyles.val, { color }]}>{value}</Text>
            <Text style={incStyles.lbl}>{label}</Text>
        </View>
    );
}
const incStyles = StyleSheet.create({
    box: { flex: 1, alignItems: 'center', borderRadius: 10, paddingVertical: 12, borderWidth: 1 },
    val: { fontSize: 22, fontFamily: FONTS.bold },
    lbl: { fontSize: 10, color: APP_COLORS.textMuted, marginTop: 2, textAlign: 'center' },
});

function InvStat({ label, value, color }: any) {
    return (
        <View style={{ flex: 1, alignItems: 'center' }}>
            <Text style={{ fontSize: 22, fontFamily: FONTS.bold, color }}>{value}</Text>
            <Text style={{ fontSize: 10, color: APP_COLORS.textMuted, marginTop: 2 }}>{label}</Text>
        </View>
    );
}

function LegendDot({ color, label }: any) {
    return (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: color }} />
            <Text style={{ fontSize: 11, color: APP_COLORS.textMuted }}>{label}</Text>
        </View>
    );
}

const styles = StyleSheet.create({
    loadCenter: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 10 },
    loadText: { fontSize: 14, color: APP_COLORS.textMuted },

    topBar: {
        flexDirection: 'row', alignItems: 'center',
        backgroundColor: '#FFFFFF', paddingHorizontal: 16,
        paddingTop: 56, paddingBottom: 14,
        borderBottomWidth: 1, borderBottomColor: '#E5E7EB', gap: 12,
    },
    backBtn: { width: 36 },
    backBtnText: { fontSize: 22, color: APP_COLORS.primary },
    title: { fontSize: 22, fontFamily: FONTS.bold, color: APP_COLORS.text },
    subtitle: { fontSize: 13, color: APP_COLORS.textMuted, marginTop: 2 },

    typeTabs: {
        flexDirection: 'row', backgroundColor: '#FFFFFF',
        paddingHorizontal: 16, paddingBottom: 12, gap: 8,
    },
    typeTab: { paddingHorizontal: 16, paddingVertical: 7, borderRadius: 20, backgroundColor: '#F3F4F6' },
    typeTabActive: { backgroundColor: APP_COLORS.primary },
    typeTabText: { fontSize: 13, color: APP_COLORS.textMuted },
    typeTabTextActive: { color: '#FFFFFF', fontFamily: FONTS.semiBold },

    content: { padding: 16, paddingBottom: 40 },
    sectionLabel: { fontSize: 14, fontFamily: FONTS.bold, color: APP_COLORS.textMuted, marginBottom: 8, marginTop: 4 },

    occupancyCard: {
        backgroundColor: '#FFFFFF', borderRadius: 16,
        padding: 18, marginBottom: 16, elevation: 2,
    },
    occRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
    occTitle: { fontSize: 16, fontFamily: FONTS.bold, color: APP_COLORS.text },
    occSub: { fontSize: 12, color: APP_COLORS.textMuted, marginTop: 2 },
    occRate: { fontSize: 40, fontFamily: FONTS.bold, color: APP_COLORS.primary },
    progressBg: { height: 10, backgroundColor: '#E5E7EB', borderRadius: 5, overflow: 'hidden', marginBottom: 12 },
    progressFill: { height: '100%', backgroundColor: APP_COLORS.primary, borderRadius: 5 },
    occChips: { flexDirection: 'row', gap: 8 },

    grid2: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 16 },
    grid3: { flexDirection: 'row', gap: 10, marginBottom: 16 },

    metricCard: {
        flex: 1, minWidth: '46%', backgroundColor: '#FFFFFF',
        borderRadius: 14, padding: 14, elevation: 2,
        borderTopWidth: 3,
    },
    metricIcon: { fontSize: 20, marginBottom: 6 },
    metricVal: { fontSize: 22, fontFamily: FONTS.bold },
    metricLabel: { fontSize: 12, color: APP_COLORS.textMuted, marginTop: 2 },
    metricSub: { fontSize: 11, color: APP_COLORS.textMuted, marginTop: 2 },

    chartCard: {
        backgroundColor: '#FFFFFF', borderRadius: 16,
        padding: 16, marginBottom: 14, elevation: 2,
    },
    chartTitle: { fontSize: 15, fontFamily: FONTS.bold, color: APP_COLORS.text, marginBottom: 16 },
    barChart: { flexDirection: 'row', alignItems: 'flex-end', height: 150, gap: 6 },
    barWrapper: { flex: 1, alignItems: 'center', height: '100%', justifyContent: 'flex-end' },
    barAmt: { fontSize: 9, color: APP_COLORS.textMuted, marginBottom: 2, textAlign: 'center' },
    barBg: {
        width: '100%', flex: 1, backgroundColor: '#F3F4F6',
        borderRadius: 6, justifyContent: 'flex-end', overflow: 'hidden',
    },
    barFill: { width: '100%', backgroundColor: '#93C5FD', borderRadius: 6 },
    barLabel: { fontSize: 11, color: APP_COLORS.textMuted, marginTop: 4 },
    barBadge: { backgroundColor: '#FEF2F2', borderRadius: 8, paddingHorizontal: 4, paddingVertical: 1, marginTop: 2 },
    barBadgeText: { fontSize: 9, color: '#DC2626', fontFamily: FONTS.bold },
    chartLegend: { flexDirection: 'row', gap: 12, marginTop: 10, flexWrap: 'wrap' },
    chartHint: { fontSize: 11, color: APP_COLORS.textMuted, textAlign: 'center', marginTop: 6 },

    invoiceDetailCard: {
        backgroundColor: '#FFFFFF', borderRadius: 16,
        padding: 16, marginBottom: 14, elevation: 2,
    },
    invRow: { flexDirection: 'row', marginBottom: 12 },
    collectionBar: { height: 8, backgroundColor: '#E5E7EB', borderRadius: 4, overflow: 'hidden', marginBottom: 4 },
    collectionFill: { height: '100%', backgroundColor: '#16A34A', borderRadius: 4 },
    collectionText: { fontSize: 12, color: APP_COLORS.textMuted, textAlign: 'right' },
});
