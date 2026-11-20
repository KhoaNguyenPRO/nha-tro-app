// src/screens/tenant/TenantHomeScreen.tsx

import React, { useEffect, useState } from 'react';
import {
    View, Text, ScrollView, TouchableOpacity,
    StyleSheet, Image, ActivityIndicator, RefreshControl,
} from 'react-native';
import { format, differenceInDays } from 'date-fns';
import { vi } from 'date-fns/locale';
import {
    collection, query, where, onSnapshot, limit, doc, getDoc,
} from 'firebase/firestore';

import { useAppSelector } from '../../store';
import { subscribeMyContract } from '../../services/contract.service';
import { markNotificationRead } from '../../services/notification.service';
import { db } from '../../config/firebase';
import { COLLECTIONS, APP_COLORS, FONTS } from '../../config/constants';
import { Contract, Room, Invoice, Notification as AppNoti } from '../../types';

const QUICK_ACTIONS = [
    { icon: '🚪', label: 'Xem phòng', screen: 'RoomView' },
    { icon: '📄', label: 'Hợp đồng', screen: 'ContractView' },
    { icon: '💳', label: 'Thanh toán', screen: 'Invoices' },
    { icon: '🔧', label: 'Báo sự cố', screen: 'Incidents' },
    { icon: '🛎️', label: 'Dịch vụ', screen: 'Services' },
    { icon: '🤖', label: 'Chat AI', screen: 'Chat' },
    { icon: '💬', label: 'Nhắn tin', screen: 'ChatList' },
    { icon: '⭐', label: 'Đánh giá', screen: 'Feedback' },
];

const STATUS_CFG: Record<string, { label: string; color: string; bg: string }> = {
    paid: { label: 'Đã thu', color: '#16A34A', bg: '#F0FDF4' },
    unpaid: { label: 'Chưa thu', color: '#2563EB', bg: '#EFF6FF' },
    overdue: { label: 'Quá hạn', color: '#DC2626', bg: '#FEF2F2' },
    partial: { label: 'Một phần', color: '#D97706', bg: '#FFFBEB' },
};

export default function TenantHomeScreen({ navigation }: any) {
    const { user } = useAppSelector((s) => s.auth);

    const [contract, setContract] = useState<Contract | null>(null);
    const [room, setRoom] = useState<Room | null>(null);
    const [invoices, setInvoices] = useState<Invoice[]>([]);
    const [notifications, setNotifications] = useState<AppNoti[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    useEffect(() => {
        if (!user) return;
        const subs: (() => void)[] = [];

        const unsubContract = subscribeMyContract(user.uid, async (c) => {
            setContract(c);
            setIsLoading(false);
            if (c?.roomId) {
                try {
                    const snap = await getDoc(doc(db, COLLECTIONS.ROOMS, c.roomId));
                    if (snap.exists()) setRoom({ roomId: snap.id, ...snap.data() } as Room);
                } catch (e) { console.error(e); }
            }
        });
        subs.push(unsubContract);

        const invQ = query(collection(db, COLLECTIONS.INVOICES), where('tenantId', '==', user.uid), limit(5));
        subs.push(onSnapshot(invQ, (snap) => {
            setInvoices(snap.docs
                .map((d) => ({ invoiceId: d.id, ...d.data() } as Invoice))
                .sort((a, b) => ((b as any).createdAt?.toMillis?.() ?? 0) - ((a as any).createdAt?.toMillis?.() ?? 0))
            );
        }));

        const notiQ = query(collection(db, COLLECTIONS.NOTIFICATIONS), where('userId', '==', user.uid), limit(10));
        subs.push(onSnapshot(notiQ, (snap) => {
            setNotifications(snap.docs
                .map((d) => ({ notiId: d.id, ...d.data() } as AppNoti))
                .sort((a, b) => ((b as any).createdAt?.toMillis?.() ?? 0) - ((a as any).createdAt?.toMillis?.() ?? 0))
            );
        }));

        return () => subs.forEach((fn) => fn());
    }, [user]);

    const onRefresh = () => { setRefreshing(true); setTimeout(() => setRefreshing(false), 1000); };

    const unpaidInvoice = invoices.find((iv) => iv.status === 'unpaid' || iv.status === 'overdue');
    const daysLeft = contract?.endDate
        ? differenceInDays((contract.endDate as any).toDate?.() ?? new Date(contract.endDate as any), new Date())
        : null;
    const unreadCount = notifications.filter((n) => !n.isRead).length;

    const handleQuickAction = (screen: string) => {
        if (screen === 'RoomView') {
            if (room) navigation.navigate('RoomView', { room, contract });
        } else if (screen === 'Services') {
            navigation.navigate('TenantServices', { roomId: room?.roomId, buildingId: room?.buildingId ?? 'building_default' });
        } else {
            navigation.navigate(screen);
        }
    };

    if (isLoading) return (
        <View style={s.loadCenter}>
            <ActivityIndicator size="large" color={APP_COLORS.primary} />
        </View>
    );

    if (!contract) return (
        <View style={{ flex: 1, backgroundColor: '#F4F6FB' }}>
            <View style={s.header}>
                <Text style={s.helloName}>Xin chào, {user?.displayName}</Text>
            </View>
            <View style={s.noContract}>
                <Text style={s.noContractEmoji}>🏘️</Text>
                <Text style={s.noContractTitle}>Chưa có hợp đồng</Text>
                <Text style={s.noContractSub}>Liên hệ chủ nhà để được gán phòng.</Text>
            </View>
        </View>
    );

    return (
        <ScrollView
            style={s.root}
            contentContainerStyle={s.content}
            showsVerticalScrollIndicator={false}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={APP_COLORS.primary} />}
        >
            {/* Header */}
            <View style={s.header}>
                <View>
                    <Text style={s.helloSub}>
                        {format(new Date(), 'EEEE, dd/MM', { locale: vi })}
                    </Text>
                    <Text style={s.helloName}>
                        {user?.displayName?.split(' ').pop()}
                    </Text>
                </View>
                <TouchableOpacity
                    style={s.bellWrap}
                    onPress={() => navigation.navigate('Notifications')}
                >
                    <Text style={{ fontSize: 20 }}>🔔</Text>
                    {unreadCount > 0 && (
                        <View style={s.bellDot}>
                            <Text style={s.bellDotText}>{unreadCount > 9 ? '9+' : unreadCount}</Text>
                        </View>
                    )}
                </TouchableOpacity>
            </View>

            {/* Card phòng */}
            <TouchableOpacity
                style={s.roomCard}
                onPress={() => room && navigation.navigate('RoomView', { room, contract })}
                activeOpacity={0.88}
            >
                {room?.images?.[0] ? (
                    <Image source={{ uri: room.images[0] }} style={s.roomImg} />
                ) : (
                    <View style={[s.roomImg, s.roomImgPlaceholder]}>
                        <Text style={{ fontSize: 36, opacity: 0.4 }}>🚪</Text>
                    </View>
                )}
                <View style={s.roomBody}>
                    <View style={s.roomTitleRow}>
                        <Text style={s.roomTitle}>Phòng {room?.roomNumber ?? '---'}</Text>
                        <View style={s.activeBadge}>
                            <Text style={s.activeBadgeText}>Đang thuê</Text>
                        </View>
                    </View>
                    <Text style={s.roomSub}>Tầng {room?.floor ?? '?'} · {room?.area ?? '?'} m²</Text>

                    <View style={s.infoGrid}>
                        <InfoCell label="Giá thuê" value={`${(room?.monthlyRent ?? 0).toLocaleString('vi-VN')}₫`} />
                        <InfoCell label="Mã HĐ" value={contract.contractCode} />
                        <InfoCell label="Hết hạn"
                            value={contract.endDate ? format((contract.endDate as any).toDate?.() ?? new Date(), 'dd/MM/yyyy') : '---'} />
                        <InfoCell label="Còn lại"
                            value={daysLeft !== null ? (daysLeft > 0 ? `${daysLeft} ngày` : 'Hết hạn') : '---'}
                            valueColor={daysLeft !== null && daysLeft < 30 ? '#D97706' : undefined} />
                    </View>

                    {daysLeft !== null && daysLeft > 0 && daysLeft <= 30 && (
                        <View style={s.warnBar}>
                            <Text style={s.warnText}>Hợp đồng còn {daysLeft} ngày — liên hệ chủ nhà để gia hạn</Text>
                        </View>
                    )}
                </View>
            </TouchableOpacity>

            {/* Hóa đơn cần thanh toán */}
            {unpaidInvoice && (
                <View style={s.payCard}>
                    <View style={s.payCardTop}>
                        <View>
                            <Text style={s.payCardLabel}>Cần thanh toán</Text>
                            <Text style={s.payCardMonth}>Hóa đơn tháng {unpaidInvoice.month}</Text>
                        </View>
                        <Text style={s.payCardAmt}>{unpaidInvoice.remainingAmount.toLocaleString('vi-VN')}₫</Text>
                    </View>
                    <TouchableOpacity
                        style={s.payBtn}
                        onPress={() => navigation.navigate('Payment', { invoice: unpaidInvoice })}
                    >
                        <Text style={s.payBtnText}>Thanh toán qua MoMo</Text>
                    </TouchableOpacity>
                </View>
            )}

            {/* Quick actions */}
            <Text style={s.sectionLabel}>Thao tác nhanh</Text>
            <View style={s.quickGrid}>
                {QUICK_ACTIONS.map((a) => (
                    <TouchableOpacity
                        key={a.label}
                        style={s.quickItem}
                        onPress={() => handleQuickAction(a.screen)}
                        activeOpacity={0.7}
                    >
                        <Text style={s.quickIcon}>{a.icon}</Text>
                        <Text style={s.quickLabel}>{a.label}</Text>
                    </TouchableOpacity>
                ))}
            </View>

            {/* Hóa đơn gần đây */}
            <View style={s.sectionRow}>
                <Text style={s.sectionLabel}>Hóa đơn gần đây</Text>
                <TouchableOpacity onPress={() => navigation.navigate('Invoices')}>
                    <Text style={s.seeAll}>Xem tất cả</Text>
                </TouchableOpacity>
            </View>

            <View style={s.listCard}>
                {invoices.length === 0 ? (
                    <Text style={s.emptyText}>Chưa có hóa đơn nào</Text>
                ) : (
                    invoices.slice(0, 3).map((inv, i) => {
                        const cfg = STATUS_CFG[inv.status] ?? STATUS_CFG.unpaid;
                        return (
                            <TouchableOpacity
                                key={inv.invoiceId}
                                style={[s.listRow, i > 0 && s.listBorder]}
                                onPress={() => navigation.navigate('Payment', { invoice: inv })}
                            >
                                <View style={{ flex: 1 }}>
                                    <Text style={s.listMain}>Tháng {inv.month}</Text>
                                    <Text style={s.listSub}>{inv.invoiceCode}</Text>
                                </View>
                                <Text style={s.listAmt}>{inv.totalAmount.toLocaleString('vi-VN')}₫</Text>
                                <View style={[s.pill, { backgroundColor: cfg.bg }]}>
                                    <Text style={[s.pillText, { color: cfg.color }]}>{cfg.label}</Text>
                                </View>
                            </TouchableOpacity>
                        );
                    })
                )}
            </View>

            {/* Thông báo chưa đọc */}
            {unreadCount > 0 && (
                <>
                    <Text style={[s.sectionLabel, { marginTop: 4 }]}>Thông báo ({unreadCount})</Text>
                    <View style={s.listCard}>
                        {notifications.filter((n) => !n.isRead).slice(0, 3).map((noti, i) => (
                            <TouchableOpacity
                                key={noti.notiId}
                                style={[s.listRow, i > 0 && s.listBorder]}
                                onPress={() => markNotificationRead(noti.notiId)}
                            >
                                <View style={s.notiDot} />
                                <View style={{ flex: 1 }}>
                                    <Text style={s.listMain}>{noti.title}</Text>
                                    <Text style={s.listSub} numberOfLines={1}>{noti.body}</Text>
                                </View>
                            </TouchableOpacity>
                        ))}
                    </View>
                </>
            )}

            <View style={{ height: 24 }} />
        </ScrollView>
    );
}

function InfoCell({ label, value, valueColor }: { label: string; value: string; valueColor?: string }) {
    return (
        <View style={s.infoCell}>
            <Text style={s.infoCellLabel}>{label}</Text>
            <Text style={[s.infoCellValue, valueColor ? { color: valueColor } : {}]}>{value}</Text>
        </View>
    );
}

const s = StyleSheet.create({
    root: { flex: 1, backgroundColor: '#F4F6FB' },
    content: { paddingBottom: 40 },
    loadCenter: { flex: 1, justifyContent: 'center', alignItems: 'center' },

    noContract: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32, gap: 10 },
    noContractEmoji: { fontSize: 56 },
    noContractTitle: { fontSize: 18, fontFamily: FONTS.bold, color: '#1A2340' },
    noContractSub: { fontSize: 14, color: APP_COLORS.textMuted, textAlign: 'center' },

    header: {
        flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
        backgroundColor: APP_COLORS.primary,
        paddingHorizontal: 20, paddingTop: 56, paddingBottom: 24,
    },
    helloSub: { fontSize: 12, color: 'rgba(255,255,255,0.7)', fontFamily: FONTS.regular, textTransform: 'capitalize' },
    helloName: { fontSize: 20, fontFamily: FONTS.bold, color: '#fff', marginTop: 2 },
    bellWrap: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.15)', justifyContent: 'center', alignItems: 'center' },
    bellDot: { position: 'absolute', top: 0, right: 0, backgroundColor: '#EF4444', width: 17, height: 17, borderRadius: 9, justifyContent: 'center', alignItems: 'center' },
    bellDotText: { fontSize: 9, fontFamily: FONTS.bold, color: '#fff' },

    roomCard: {
        backgroundColor: '#fff', marginHorizontal: 16, marginTop: -14,
        borderRadius: 16, overflow: 'hidden',
        borderWidth: 1, borderColor: '#E8ECF4',
        marginBottom: 16,
    },
    roomImg: { width: '100%', height: 160, backgroundColor: '#EEF0F5' },
    roomImgPlaceholder: { justifyContent: 'center', alignItems: 'center' },
    roomBody: { padding: 16 },
    roomTitleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 2 },
    roomTitle: { fontSize: 18, fontFamily: FONTS.bold, color: '#1A2340' },
    roomSub: { fontSize: 12, color: APP_COLORS.textMuted, marginBottom: 14, fontFamily: FONTS.regular },
    activeBadge: { backgroundColor: '#EFF6FF', borderRadius: 6, paddingHorizontal: 10, paddingVertical: 4 },
    activeBadgeText: { fontSize: 11, color: APP_COLORS.primary, fontFamily: FONTS.semiBold },

    infoGrid: { flexDirection: 'row', flexWrap: 'wrap', borderRadius: 10, overflow: 'hidden', borderWidth: 1, borderColor: '#F0F2F8' },
    infoCell: { width: '50%', padding: 10, backgroundColor: '#FAFBFD', borderRightWidth: 0.5, borderBottomWidth: 0.5, borderColor: '#ECEEF5' },
    infoCellLabel: { fontSize: 10, color: APP_COLORS.textMuted, fontFamily: FONTS.regular, marginBottom: 2 },
    infoCellValue: { fontSize: 13, fontFamily: FONTS.semiBold, color: '#1A2340' },

    warnBar: { backgroundColor: '#FFFBEB', borderRadius: 8, padding: 10, marginTop: 12, borderWidth: 1, borderColor: '#FDE68A' },
    warnText: { fontSize: 12, color: '#92400E', fontFamily: FONTS.regular },

    payCard: {
        backgroundColor: '#fff', marginHorizontal: 16, borderRadius: 14,
        padding: 16, marginBottom: 16,
        borderWidth: 1, borderColor: '#DBEAFE',
        borderLeftWidth: 4, borderLeftColor: APP_COLORS.primary,
    },
    payCardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
    payCardLabel: { fontSize: 12, color: APP_COLORS.textMuted, fontFamily: FONTS.regular },
    payCardMonth: { fontSize: 15, fontFamily: FONTS.semiBold, color: '#1A2340', marginTop: 2 },
    payCardAmt: { fontSize: 20, fontFamily: FONTS.bold, color: APP_COLORS.primary },
    payBtn: { backgroundColor: '#9F1239', borderRadius: 10, paddingVertical: 13, alignItems: 'center' },
    payBtnText: { fontSize: 14, fontFamily: FONTS.bold, color: '#fff' },

    sectionRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, marginBottom: 10 },
    sectionLabel: { fontSize: 15, fontFamily: FONTS.bold, color: '#1A2340', paddingHorizontal: 16, marginBottom: 10 },
    seeAll: { fontSize: 13, color: APP_COLORS.primary, fontFamily: FONTS.medium },

    quickGrid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 12, gap: 8, marginBottom: 20 },
    quickItem: {
        width: '22%', backgroundColor: '#fff', borderRadius: 14,
        paddingVertical: 13, alignItems: 'center', gap: 5,
        borderWidth: 1, borderColor: '#E8ECF4',
    },
    quickIcon: { fontSize: 20 },
    quickLabel: { fontSize: 10, fontFamily: FONTS.medium, color: '#3D4A5C', textAlign: 'center' },

    listCard: { backgroundColor: '#fff', marginHorizontal: 16, borderRadius: 14, overflow: 'hidden', borderWidth: 1, borderColor: '#E8ECF4', marginBottom: 16 },
    listRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 13, gap: 10 },
    listBorder: { borderTopWidth: 1, borderTopColor: '#F3F4F6' },
    listMain: { fontSize: 14, fontFamily: FONTS.medium, color: '#1A2340' },
    listSub: { fontSize: 11, color: APP_COLORS.textMuted, marginTop: 1, fontFamily: FONTS.regular },
    listAmt: { fontSize: 14, fontFamily: FONTS.semiBold, color: '#1A2340', marginRight: 8 },
    pill: { borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
    pillText: { fontSize: 11, fontFamily: FONTS.semiBold },
    emptyText: { fontSize: 14, color: APP_COLORS.textMuted, textAlign: 'center', padding: 20, fontFamily: FONTS.regular },

    notiDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: APP_COLORS.primary, marginTop: 4 },
});
