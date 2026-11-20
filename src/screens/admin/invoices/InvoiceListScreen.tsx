// src/screens/admin/invoices/InvoiceListScreen.tsx

import React, { useEffect, useState } from 'react';
import {
    View, Text, FlatList, TouchableOpacity,
    StyleSheet, ActivityIndicator, TextInput,
    RefreshControl, Alert,
} from 'react-native';
import {
    collection, query, where,
    onSnapshot, updateDoc, doc, serverTimestamp,
} from 'firebase/firestore';
import { format, subMonths, addMonths } from 'date-fns';
import { vi } from 'date-fns/locale';

import { db } from '../../../config/firebase';
import { COLLECTIONS, APP_COLORS, FONTS } from '../../../config/constants';
import { Invoice } from '../../../types';

// ─── Config ───────────────────────────────────────────────
const BUILDING_ID = 'building_default';

const STATUS_CFG: Record<string, { label: string; color: string; bg: string }> = {
    paid: { label: 'Đã thu', color: '#16A34A', bg: '#F0FDF4' },
    unpaid: { label: 'Chưa thu', color: '#2563EB', bg: '#EFF6FF' },
    overdue: { label: 'Quá hạn', color: '#DC2626', bg: '#FEF2F2' },
    partial: { label: 'Một phần', color: '#D97706', bg: '#FFFBEB' },
    cancelled: { label: 'Đã hủy', color: '#6B7280', bg: '#F3F4F6' },
};

const STATUS_TABS = [
    { key: 'all' as const, label: 'Tất cả' },
    { key: 'unpaid' as const, label: 'Chưa thu' },
    { key: 'paid' as const, label: 'Đã thu' },
    { key: 'overdue' as const, label: 'Quá hạn' },
    { key: 'partial' as const, label: 'Một phần' },
];

export default function InvoiceListScreen({ navigation }: any) {
    const [invoices, setInvoices] = useState<Invoice[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [filterStatus, setFilterStatus] = useState<'all' | Invoice['status']>('all');
    const [filterMonth, setFilterMonth] = useState(format(new Date(), 'yyyy-MM'));
    const [searchQuery, setSearchQuery] = useState('');

    // ── Lắng nghe hóa đơn realtime ─────────────────────────
    useEffect(() => {
        // FIX: Bỏ user?.buildingId, dùng BUILDING_ID + bỏ orderBy
        const q = query(
            collection(db, COLLECTIONS.INVOICES),
            where('buildingId', '==', BUILDING_ID),
            where('month', '==', filterMonth)
        );

        const unsub = onSnapshot(
            q,
            (snap) => {
                setInvoices(
                    snap.docs.map((d) => ({ invoiceId: d.id, ...d.data() } as Invoice))
                );
                setIsLoading(false);
                setRefreshing(false);
            },
            (error) => {
                console.error('InvoiceList error:', error.message);
                setIsLoading(false);
                setRefreshing(false);
            }
        );

        return () => unsub();
    }, [filterMonth]);

    // ── Chuyển tháng ───────────────────────────────────────
    const changeMonth = (dir: 'prev' | 'next') => {
        const base = new Date(filterMonth + '-01');
        const next = dir === 'prev' ? subMonths(base, 1) : addMonths(base, 1);
        setFilterMonth(format(next, 'yyyy-MM'));
        setIsLoading(true);
    };

    // ── Lọc + tìm kiếm ─────────────────────────────────────
    const filtered = invoices.filter((inv) => {
        const matchStatus = filterStatus === 'all' || inv.status === filterStatus;
        const q = searchQuery.toLowerCase().trim();
        const matchSearch = !q
            || inv.invoiceCode?.toLowerCase().includes(q)
            || inv.roomId?.toLowerCase().includes(q);
        return matchStatus && matchSearch;
    });

    // ── Thống kê ───────────────────────────────────────────
    const summary = {
        totalCount: invoices.length,
        paidCount: invoices.filter((i) => i.status === 'paid').length,
        unpaidCount: invoices.filter((i) => i.status === 'unpaid').length,
        overdueCount: invoices.filter((i) => i.status === 'overdue').length,
        totalRevenue: invoices
            .filter((i) => i.status === 'paid')
            .reduce((s, i) => s + (i.totalAmount ?? 0), 0),
        overdueAmount: invoices
            .filter((i) => i.status === 'overdue')
            .reduce((s, i) => s + (i.remainingAmount ?? 0), 0),
    };

    // ── Long press actions ─────────────────────────────────
    const handleLongPress = (invoice: Invoice) => {
        if (invoice.status === 'paid') {
            Alert.alert('Hóa đơn đã thu', 'Không thể thay đổi hóa đơn đã thanh toán.');
            return;
        }
        Alert.alert(
            `HĐ ${invoice.invoiceCode}`,
            `Tháng ${invoice.month} · ${invoice.totalAmount?.toLocaleString('vi-VN')}₫`,
            [
                {
                    text: '💳 Xác nhận thu tiền mặt',
                    onPress: () => {
                        Alert.alert(
                            'Xác nhận thu tiền mặt',
                            `Thu: ${invoice.remainingAmount?.toLocaleString('vi-VN')}₫`,
                            [
                                { text: 'Hủy', style: 'cancel' },
                                {
                                    text: 'Xác nhận',
                                    onPress: async () => {
                                        try {
                                            await updateDoc(doc(db, COLLECTIONS.INVOICES, invoice.invoiceId), {
                                                status: 'paid',
                                                paidAmount: invoice.totalAmount,
                                                remainingAmount: 0,
                                                updatedAt: serverTimestamp(),
                                            });
                                        } catch (e: any) { Alert.alert('Lỗi', e.message); }
                                    },
                                },
                            ]
                        );
                    },
                },
                {
                    text: '🗑️ Hủy hóa đơn',
                    style: 'destructive',
                    onPress: () => {
                        Alert.alert('Hủy hóa đơn', 'Không thể hoàn tác. Tiếp tục?', [
                            { text: 'Không', style: 'cancel' },
                            {
                                text: 'Hủy HĐ', style: 'destructive',
                                onPress: async () => {
                                    try {
                                        await updateDoc(doc(db, COLLECTIONS.INVOICES, invoice.invoiceId), {
                                            status: 'cancelled', updatedAt: serverTimestamp(),
                                        });
                                    } catch (e: any) { Alert.alert('Lỗi', e.message); }
                                },
                            },
                        ]);
                    },
                },
                { text: 'Đóng', style: 'cancel' },
            ]
        );
    };

    // ── Header component ────────────────────────────────────
    const ListHeader = () => (
        <View>
            {/* Chọn tháng */}
            <View style={styles.monthRow}>
                <TouchableOpacity style={styles.monthBtn} onPress={() => changeMonth('prev')}>
                    <Text style={styles.monthArrow}>‹</Text>
                </TouchableOpacity>
                <View style={styles.monthCenter}>
                    <Text style={styles.monthLabel}>
                        {format(new Date(filterMonth + '-01'), 'MMMM yyyy', { locale: vi })}
                    </Text>
                    <Text style={styles.monthSub}>{filterMonth}</Text>
                </View>
                <TouchableOpacity style={styles.monthBtn} onPress={() => changeMonth('next')}>
                    <Text style={styles.monthArrow}>›</Text>
                </TouchableOpacity>
            </View>

            {/* Card doanh thu */}
            <View style={styles.revenueCard}>
                <View style={{ flex: 1 }}>
                    <Text style={styles.revenueLabel}>Đã thu tháng này</Text>
                    <Text style={styles.revenueAmt}>
                        {summary.totalRevenue >= 1_000_000
                            ? `${(summary.totalRevenue / 1_000_000).toFixed(1)}M₫`
                            : `${summary.totalRevenue.toLocaleString('vi-VN')}₫`}
                    </Text>
                    <Text style={styles.revenueSub}>{summary.paidCount}/{summary.totalCount} hóa đơn</Text>
                </View>
                {summary.overdueCount > 0 && (
                    <View style={styles.overdueBox}>
                        <Text style={styles.overdueNum}>{summary.overdueCount}</Text>
                        <Text style={styles.overdueLabel}>quá hạn</Text>
                        <Text style={styles.overdueAmt}>
                            {(summary.overdueAmount / 1_000_000).toFixed(1)}M₫
                        </Text>
                    </View>
                )}
            </View>

            {/* Stats 4 ô */}
            <View style={styles.statsGrid}>
                {[
                    { label: 'Tổng', value: summary.totalCount, color: '#6B7280', bg: '#F9FAFB' },
                    { label: 'Đã thu', value: summary.paidCount, color: '#16A34A', bg: '#F0FDF4' },
                    { label: 'Chưa thu', value: summary.unpaidCount, color: '#2563EB', bg: '#EFF6FF' },
                    { label: 'Quá hạn', value: summary.overdueCount, color: '#DC2626', bg: '#FEF2F2' },
                ].map((s) => (
                    <View key={s.label} style={[styles.statBox, { backgroundColor: s.bg }]}>
                        <Text style={[styles.statNum, { color: s.color }]}>{s.value}</Text>
                        <Text style={styles.statLabel}>{s.label}</Text>
                    </View>
                ))}
            </View>

            {/* Search */}
            <View style={styles.searchBox}>
                <Text style={{ fontSize: 16 }}>🔍</Text>
                <TextInput
                    style={styles.searchInput}
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                    placeholder="Tìm mã hóa đơn, số phòng..."
                    placeholderTextColor={APP_COLORS.textMuted}
                />
                {searchQuery.length > 0 && (
                    <TouchableOpacity onPress={() => setSearchQuery('')}>
                        <Text style={{ fontSize: 16, color: APP_COLORS.textMuted }}>✕</Text>
                    </TouchableOpacity>
                )}
            </View>

            {/* Filter tabs */}
            <View style={styles.tabRow}>
                {STATUS_TABS.map((tab) => (
                    <TouchableOpacity
                        key={tab.key}
                        style={[styles.tab, filterStatus === tab.key && styles.tabActive]}
                        onPress={() => setFilterStatus(tab.key)}
                    >
                        <Text style={[styles.tabText, filterStatus === tab.key && styles.tabTextActive]}>
                            {tab.label}
                        </Text>
                    </TouchableOpacity>
                ))}
            </View>

            <Text style={styles.resultCount}>
                {filtered.length} hóa đơn
                {searchQuery ? ` · "${searchQuery}"` : ''}
            </Text>
        </View>
    );

    // ─────────────────────────────────────────────────────────
    return (
        <View style={styles.container}>
            {/* TopBar */}
            <View style={styles.topBar}>
                <View>
                    <Text style={styles.pageTitle}>Hóa đơn</Text>
                    <Text style={styles.pageSub}>{filterMonth}</Text>
                </View>
                <TouchableOpacity
                    style={styles.createBtn}
                    onPress={() => navigation.navigate('InvoiceGenerate', { roomId: '' })}
                >
                    <Text style={styles.createBtnText}>+ Tạo</Text>
                </TouchableOpacity>
            </View>

            {isLoading ? (
                <View style={styles.loadingBox}>
                    <ActivityIndicator size="large" color={APP_COLORS.primary} />
                    <Text style={styles.loadingText}>Đang tải hóa đơn...</Text>
                </View>
            ) : (
                <FlatList
                    data={filtered}
                    keyExtractor={(item) => item.invoiceId}
                    ListHeaderComponent={ListHeader}
                    contentContainerStyle={styles.list}
                    showsVerticalScrollIndicator={false}
                    refreshControl={
                        <RefreshControl
                            refreshing={refreshing}
                            onRefresh={() => setRefreshing(true)}
                            tintColor={APP_COLORS.primary}
                        />
                    }
                    ListEmptyComponent={
                        <View style={styles.empty}>
                            <Text style={{ fontSize: 48 }}>📄</Text>
                            <Text style={styles.emptyTitle}>
                                {searchQuery ? 'Không tìm thấy' : 'Chưa có hóa đơn tháng này'}
                            </Text>
                            <Text style={styles.emptySub}>
                                {searchQuery
                                    ? `Không có kết quả cho "${searchQuery}"`
                                    : 'Nhấn "+ Tạo" để tạo hóa đơn'}
                            </Text>
                        </View>
                    }
                    renderItem={({ item }) => {
                        const cfg = STATUS_CFG[item.status] ?? STATUS_CFG.unpaid;
                        const isOverdue = item.status === 'overdue';
                        const needsPay = item.status === 'unpaid' || isOverdue;

                        const fmtDue = () => {
                            try {
                                return format((item.dueDate as any)?.toDate?.() ?? new Date(), 'dd/MM/yyyy');
                            } catch { return '---'; }
                        };

                        return (
                            <TouchableOpacity
                                style={[styles.card, isOverdue && styles.cardOverdue]}
                                onPress={() => navigation.navigate('InvoiceDetail', { invoice: item })}
                                onLongPress={() => handleLongPress(item)}
                                activeOpacity={0.85}
                            >
                                <View style={styles.cardRow}>
                                    <Text style={styles.cardCode}>{item.invoiceCode}</Text>
                                    <View style={[styles.badge, { backgroundColor: cfg.bg }]}>
                                        <Text style={[styles.badgeText, { color: cfg.color }]}>{cfg.label}</Text>
                                    </View>
                                </View>

                                <Text style={styles.cardMonth}>Tháng {item.month}</Text>

                                <View style={styles.amtGrid}>
                                    {[
                                        { label: '🏠 Thuê', value: item.rentAmount },
                                        { label: '⚡ Điện', value: item.electricAmount },
                                        { label: '💧 Nước', value: item.waterAmount },
                                    ].map(({ label, value }) =>
                                        value > 0 ? (
                                            <View key={label} style={styles.amtRow}>
                                                <Text style={styles.amtLabel}>{label}</Text>
                                                <Text style={styles.amtValue}>
                                                    {value.toLocaleString('vi-VN')}₫
                                                </Text>
                                            </View>
                                        ) : null
                                    )}
                                </View>

                                <View style={styles.cardFooter}>
                                    <View>
                                        <Text style={styles.totalLabel}>Tổng cộng</Text>
                                        <Text style={styles.totalAmt}>
                                            {item.totalAmount?.toLocaleString('vi-VN')}₫
                                        </Text>
                                        {needsPay && item.remainingAmount > 0 && (
                                            <Text style={styles.remainAmt}>
                                                Còn: {item.remainingAmount?.toLocaleString('vi-VN')}₫
                                            </Text>
                                        )}
                                    </View>
                                    <View style={{ alignItems: 'flex-end' }}>
                                        <Text style={[styles.dueDate, isOverdue && { color: APP_COLORS.danger }]}>
                                            {isOverdue ? '⚠️' : '📅'} {fmtDue()}
                                        </Text>
                                        {needsPay && (
                                            <Text style={styles.holdHint}>Giữ để thao tác</Text>
                                        )}
                                    </View>
                                </View>
                            </TouchableOpacity>
                        );
                    }}
                />
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F9FAFB' },
    topBar: {
        flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
        backgroundColor: '#FFFFFF', paddingHorizontal: 16,
        paddingTop: 56, paddingBottom: 14,
        borderBottomWidth: 1, borderBottomColor: '#E5E7EB',
    },
    pageTitle: { fontSize: 22, fontFamily: FONTS.bold, color: APP_COLORS.text },
    pageSub: { fontSize: 12, color: APP_COLORS.textMuted, marginTop: 2 },
    createBtn: { backgroundColor: APP_COLORS.primary, borderRadius: 8, paddingHorizontal: 14, paddingVertical: 8 },
    createBtnText: { color: '#FFFFFF', fontFamily: FONTS.semiBold, fontSize: 14 },
    loadingBox: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 12 },
    loadingText: { fontSize: 14, color: APP_COLORS.textMuted },
    list: { padding: 16, paddingBottom: 40 },

    monthRow: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
        backgroundColor: '#FFFFFF', borderRadius: 14, padding: 14, marginBottom: 12,
        elevation: 2,
    },
    monthBtn: { padding: 6 },
    monthArrow: { fontSize: 30, color: APP_COLORS.primary, fontFamily: FONTS.regular },
    monthCenter: { alignItems: 'center', flex: 1 },
    monthLabel: { fontSize: 17, fontFamily: FONTS.bold, color: APP_COLORS.text, textTransform: 'capitalize' },
    monthSub: { fontSize: 12, color: APP_COLORS.textMuted, marginTop: 2 },

    revenueCard: {
        backgroundColor: '#FFFFFF', borderRadius: 14, padding: 16,
        marginBottom: 12, elevation: 2,
        flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
        borderLeftWidth: 4, borderLeftColor: APP_COLORS.success,
    },
    revenueLabel: { fontSize: 12, color: APP_COLORS.textMuted },
    revenueAmt: { fontSize: 28, fontFamily: FONTS.bold, color: APP_COLORS.success, marginVertical: 4 },
    revenueSub: { fontSize: 12, color: APP_COLORS.textMuted },
    overdueBox: {
        backgroundColor: '#FEF2F2', borderRadius: 10, padding: 10,
        alignItems: 'center', borderWidth: 1, borderColor: '#FECACA', minWidth: 90,
    },
    overdueNum: { fontSize: 22, fontFamily: FONTS.bold, color: '#DC2626' },
    overdueLabel: { fontSize: 10, color: '#B91C1C', marginTop: 1 },
    overdueAmt: { fontSize: 11, fontFamily: FONTS.semiBold, color: '#DC2626', marginTop: 2 },

    statsGrid: { flexDirection: 'row', gap: 8, marginBottom: 12 },
    statBox: { flex: 1, alignItems: 'center', borderRadius: 10, paddingVertical: 10 },
    statNum: { fontSize: 20, fontFamily: FONTS.bold },
    statLabel: { fontSize: 10, color: APP_COLORS.textMuted, marginTop: 2, textAlign: 'center' },

    searchBox: {
        flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFFFF',
        borderRadius: 10, borderWidth: 1, borderColor: '#E5E7EB',
        paddingHorizontal: 12, paddingVertical: 11, marginBottom: 12, gap: 8,
    },
    searchInput: { flex: 1, fontSize: 15, color: APP_COLORS.text, padding: 0 },

    tabRow: { flexDirection: 'row', gap: 8, marginBottom: 10, flexWrap: 'wrap' },
    tab: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 20, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E5E7EB' },
    tabActive: { backgroundColor: APP_COLORS.primary, borderColor: APP_COLORS.primary },
    tabText: { fontSize: 13, color: APP_COLORS.textMuted },
    tabTextActive: { color: '#FFFFFF', fontFamily: FONTS.semiBold },
    resultCount: { fontSize: 13, color: APP_COLORS.textMuted, marginBottom: 8 },

    empty: { alignItems: 'center', marginTop: 60, gap: 10 },
    emptyTitle: { fontSize: 17, fontFamily: FONTS.semiBold, color: APP_COLORS.text },
    emptySub: { fontSize: 13, color: APP_COLORS.textMuted, textAlign: 'center' },

    card: {
        backgroundColor: '#FFFFFF', borderRadius: 14, padding: 14,
        marginBottom: 10, elevation: 2,
    },
    cardOverdue: { borderWidth: 1.5, borderColor: '#FECACA' },
    cardRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
    cardCode: { fontSize: 15, fontFamily: FONTS.bold, color: APP_COLORS.text },
    badge: { borderRadius: 6, paddingHorizontal: 10, paddingVertical: 3 },
    badgeText: { fontSize: 12, fontFamily: FONTS.semiBold },
    cardMonth: { fontSize: 12, color: APP_COLORS.textMuted, marginBottom: 10 },
    amtGrid: { backgroundColor: '#F9FAFB', borderRadius: 8, padding: 10, marginBottom: 10 },
    amtRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3 },
    amtLabel: { fontSize: 12, color: APP_COLORS.textMuted },
    amtValue: { fontSize: 12, fontFamily: FONTS.medium, color: APP_COLORS.text },
    cardFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', paddingTop: 8, borderTopWidth: 0.5, borderTopColor: '#F3F4F6' },
    totalLabel: { fontSize: 11, color: APP_COLORS.textMuted },
    totalAmt: { fontSize: 18, fontFamily: FONTS.bold, color: APP_COLORS.primary },
    remainAmt: { fontSize: 12, fontFamily: FONTS.semiBold, color: APP_COLORS.danger, marginTop: 2 },
    dueDate: { fontSize: 12, color: APP_COLORS.textMuted },
    holdHint: { fontSize: 11, color: APP_COLORS.textMuted, fontStyle: 'italic', marginTop: 2 },
});
