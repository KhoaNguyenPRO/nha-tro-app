// src/screens/tenant/InvoiceListTenantScreen.tsx

import React, { useEffect, useState } from 'react';
import {
    View, Text, FlatList, TouchableOpacity,
    StyleSheet, ActivityIndicator, RefreshControl,
} from 'react-native';
import { format } from 'date-fns';

import { useAppSelector } from '../../store';
import { subscribeRecentInvoices } from '../../services/tenant.service';
import { Invoice } from '../../types';
import { APP_COLORS, FONTS } from '../../config/constants';

// ── Cấu hình trạng thái hóa đơn ──────────────────────────
const STATUS_CFG: Record<string, { label: string; color: string; bg: string }> = {
    paid:    { label: 'Đã thanh toán', color: '#16A34A', bg: '#F0FDF4' },
    unpaid:  { label: 'Chưa thanh toán', color: '#2563EB', bg: '#EFF6FF' },
    overdue: { label: 'Quá hạn',         color: '#DC2626', bg: '#FEF2F2' },
    partial: { label: 'Thanh toán 1 phần', color: '#D97706', bg: '#FFFBEB' },
};

const FILTER_TABS = [
    { key: 'all',    label: 'Tất cả' },
    { key: 'unpaid', label: 'Chưa trả' },
    { key: 'overdue',label: 'Quá hạn' },
    { key: 'paid',   label: 'Đã trả' },
];

export default function InvoiceListTenantScreen({ navigation }: any) {
    const { user } = useAppSelector((s) => s.auth);

    const [invoices, setInvoices]   = useState<Invoice[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [activeTab, setActiveTab] = useState<string>('all');

    useEffect(() => {
        if (!user) return;
        const unsub = subscribeRecentInvoices(user.uid, (data) => {
            setInvoices(data);
            setIsLoading(false);
        });
        return () => unsub();
    }, [user]);

    const onRefresh = () => {
        setRefreshing(true);
        setTimeout(() => setRefreshing(false), 800);
    };

    // Lọc theo tab đang chọn
    const filtered = activeTab === 'all'
        ? invoices
        : invoices.filter((iv) => iv.status === activeTab);

    // Tổng tiền chưa trả
    const totalOwed = invoices
        .filter((iv) => iv.status === 'unpaid' || iv.status === 'overdue')
        .reduce((sum, iv) => sum + iv.remainingAmount, 0);

    // ── Render mỗi hóa đơn ──────────────────────────────
    const renderItem = ({ item }: { item: Invoice }) => {
        const cfg = STATUS_CFG[item.status] ?? STATUS_CFG.unpaid;
        const canPay = item.status === 'unpaid' || item.status === 'overdue' || item.status === 'partial';

        const issueDate = item.createdAt
            ? format((item.createdAt as any).toDate?.() ?? new Date(item.createdAt as any), 'dd/MM/yyyy')
            : '---';

        return (
            <View style={styles.card}>
                {/* Header card */}
                <View style={styles.cardHeader}>
                    <View>
                        <Text style={styles.invoiceMonth}>Tháng {item.month}</Text>
                        <Text style={styles.invoiceCode}>{item.invoiceCode}</Text>
                    </View>
                    <View style={[styles.statusPill, { backgroundColor: cfg.bg }]}>
                        <Text style={[styles.statusPillText, { color: cfg.color }]}>
                            {cfg.label}
                        </Text>
                    </View>
                </View>

                {/* Thông tin số tiền */}
                <View style={styles.amtRow}>
                    <View style={styles.amtItem}>
                        <Text style={styles.amtLabel}>Tổng tiền</Text>
                        <Text style={styles.amtValue}>
                            {item.totalAmount.toLocaleString('vi-VN')}₫
                        </Text>
                    </View>
                    <View style={styles.amtDivider} />
                    <View style={styles.amtItem}>
                        <Text style={styles.amtLabel}>Còn phải trả</Text>
                        <Text style={[styles.amtValue, { color: item.remainingAmount > 0 ? APP_COLORS.danger : APP_COLORS.success }]}>
                            {item.remainingAmount.toLocaleString('vi-VN')}₫
                        </Text>
                    </View>
                    <View style={styles.amtDivider} />
                    <View style={styles.amtItem}>
                        <Text style={styles.amtLabel}>Ngày phát</Text>
                        <Text style={styles.amtValue}>{issueDate}</Text>
                    </View>
                </View>

                {/* Nút thanh toán (chỉ hiện khi cần) */}
                {canPay && (
                    <TouchableOpacity
                        style={styles.payBtn}
                        onPress={() => navigation.navigate('Payment', { invoice: item })}
                        activeOpacity={0.85}
                    >
                        <Text style={styles.payBtnText}>💳  Thanh toán ngay</Text>
                    </TouchableOpacity>
                )}
            </View>
        );
    };

    if (isLoading) {
        return (
            <View style={styles.centered}>
                <ActivityIndicator size="large" color={APP_COLORS.primary} />
                <Text style={styles.loadingText}>Đang tải hóa đơn...</Text>
            </View>
        );
    }

    return (
        <View style={styles.container}>
            {/* ── Header ─────────────────────────────────── */}
            <View style={styles.header}>
                <Text style={styles.headerTitle}>Hóa đơn của tôi</Text>
                {totalOwed > 0 && (
                    <View style={styles.owedBadge}>
                        <Text style={styles.owedText}>
                            Còn nợ: {totalOwed.toLocaleString('vi-VN')}₫
                        </Text>
                    </View>
                )}
            </View>

            {/* ── Filter tabs ─────────────────────────────── */}
            <View style={styles.tabs}>
                {FILTER_TABS.map((tab) => {
                    const count = tab.key === 'all'
                        ? invoices.length
                        : invoices.filter((iv) => iv.status === tab.key).length;
                    const active = activeTab === tab.key;
                    return (
                        <TouchableOpacity
                            key={tab.key}
                            style={[styles.tab, active && styles.tabActive]}
                            onPress={() => setActiveTab(tab.key)}
                        >
                            <Text style={[styles.tabText, active && styles.tabTextActive]}>
                                {tab.label}
                                {count > 0 ? ` (${count})` : ''}
                            </Text>
                        </TouchableOpacity>
                    );
                })}
            </View>

            {/* ── Danh sách ───────────────────────────────── */}
            <FlatList
                data={filtered}
                keyExtractor={(item) => item.invoiceId}
                renderItem={renderItem}
                contentContainerStyle={styles.list}
                showsVerticalScrollIndicator={false}
                refreshControl={
                    <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
                }
                ListEmptyComponent={
                    <View style={styles.emptyBox}>
                        <Text style={styles.emptyIcon}>📋</Text>
                        <Text style={styles.emptyText}>Không có hóa đơn nào</Text>
                    </View>
                }
            />
        </View>
    );
}

// ── Styles ──────────────────────────────────────────────
const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F9FAFB' },
    centered: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 12 },
    loadingText: { fontSize: 14, color: APP_COLORS.textMuted },

    header: {
        backgroundColor: APP_COLORS.primary,
        paddingHorizontal: 16, paddingTop: 56, paddingBottom: 20,
    },
    headerTitle: { fontSize: 22, fontFamily: FONTS.bold, color: '#FFF' },
    owedBadge: {
        marginTop: 8, alignSelf: 'flex-start',
        backgroundColor: 'rgba(255,255,255,0.2)',
        borderRadius: 20, paddingHorizontal: 12, paddingVertical: 5,
    },
    owedText: { fontSize: 13, color: '#FFF', fontFamily: FONTS.semiBold },

    tabs: {
        flexDirection: 'row', backgroundColor: '#FFF',
        paddingHorizontal: 12, paddingVertical: 8, gap: 6,
        borderBottomWidth: 1, borderBottomColor: '#E5E7EB',
    },
    tab: {
        flex: 1, paddingVertical: 7, borderRadius: 8,
        alignItems: 'center', backgroundColor: '#F3F4F6',
    },
    tabActive: { backgroundColor: APP_COLORS.primary },
    tabText: { fontSize: 11, color: APP_COLORS.textMuted, fontFamily: FONTS.semiBold },
    tabTextActive: { color: '#FFF' },

    list: { padding: 16, gap: 12 },

    card: {
        backgroundColor: '#FFF', borderRadius: 14,
        padding: 16, elevation: 2,
        shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.06, shadowRadius: 4,
    },
    cardHeader: {
        flexDirection: 'row', justifyContent: 'space-between',
        alignItems: 'flex-start', marginBottom: 14,
    },
    invoiceMonth: { fontSize: 16, fontFamily: FONTS.bold, color: APP_COLORS.text },
    invoiceCode:  { fontSize: 11, color: APP_COLORS.textMuted, marginTop: 2 },
    statusPill:   { borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 },
    statusPillText: { fontSize: 11, fontFamily: FONTS.bold },

    amtRow: {
        flexDirection: 'row', backgroundColor: '#F9FAFB',
        borderRadius: 10, padding: 12, marginBottom: 14,
    },
    amtItem:    { flex: 1, alignItems: 'center' },
    amtDivider: { width: 1, backgroundColor: '#E5E7EB', marginVertical: 2 },
    amtLabel:   { fontSize: 10, color: APP_COLORS.textMuted, marginBottom: 4 },
    amtValue:   { fontSize: 13, fontFamily: FONTS.bold, color: APP_COLORS.text },

    payBtn: {
        backgroundColor: '#AE2070', borderRadius: 10,
        paddingVertical: 13, alignItems: 'center',
    },
    payBtnText: { color: '#FFF', fontSize: 14, fontFamily: FONTS.bold },

    emptyBox: { flex: 1, alignItems: 'center', paddingTop: 60, gap: 10 },
    emptyIcon: { fontSize: 48 },
    emptyText: { fontSize: 15, color: APP_COLORS.textMuted },
});
