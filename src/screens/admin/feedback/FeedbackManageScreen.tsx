// src/screens/admin/feedback/FeedbackManageScreen.tsx
// Admin xem và duyệt đánh giá

import React, { useEffect, useState } from 'react';
import {
    View, Text, FlatList, TouchableOpacity, StyleSheet,
    Alert, ActivityIndicator, RefreshControl,
} from 'react-native';
import {
    collection, query, onSnapshot,
    updateDoc, doc, serverTimestamp, deleteDoc,
} from 'firebase/firestore';
import { format } from 'date-fns';
import { vi } from 'date-fns/locale';

import { db } from '../../../config/firebase';
import { APP_COLORS, FONTS } from '../../../config/constants';
import { useAppSelector } from '../../../store';

interface Feedback {
    feedbackId: string;
    userId: string;
    roomId: string;
    tenantId: string;
    rating: number;
    cleanlinessRating: number;
    serviceRating: number;
    managementRating: number;
    comment: string;
    isAnonymous: boolean;
    isApproved: boolean;
    approvedBy: string;
    createdAt: any;
}

const FILTER_TABS = [
    { key: 'all', label: 'Tất cả' },
    { key: 'pending', label: 'Chờ duyệt' },
    { key: 'approved', label: 'Đã duyệt' },
];

function Stars({ value, size = 14 }: { value: number; size?: number }) {
    return (
        <Text style={{ fontSize: size, letterSpacing: 1 }}>
            {[1, 2, 3, 4, 5].map((s) => s <= Math.round(value) ? '★' : '☆').join('')}
        </Text>
    );
}

export default function FeedbackManageScreen({ navigation }: any) {
    const { user } = useAppSelector((s) => s.auth);
    const [feedbacks, setFeedbacks] = useState<Feedback[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [filter, setFilter] = useState<'all' | 'pending' | 'approved'>('all');

    useEffect(() => {
        const q = query(collection(db, 'feedback'));
        const unsub = onSnapshot(q, (snap) => {
            const data = snap.docs
                .map((d) => ({ feedbackId: d.id, ...d.data() } as Feedback))
                .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
            setFeedbacks(data);
            setIsLoading(false);
            setRefreshing(false);
        }, (err) => { console.error(err); setIsLoading(false); });
        return () => unsub();
    }, []);

    const filtered = feedbacks.filter((f) => {
        if (filter === 'pending') return !f.isApproved;
        if (filter === 'approved') return f.isApproved;
        return true;
    });

    const stats = {
        total: feedbacks.length,
        pending: feedbacks.filter((f) => !f.isApproved).length,
        approved: feedbacks.filter((f) => f.isApproved).length,
        avgRating: feedbacks.length
            ? Math.round(feedbacks.reduce((s, f) => s + f.rating, 0) / feedbacks.length * 10) / 10
            : 0,
    };

    const handleApprove = async (fb: Feedback) => {
        try {
            await updateDoc(doc(db, 'feedback', fb.feedbackId), {
                isApproved: true, approvedBy: user!.uid, updatedAt: serverTimestamp(),
            });
        } catch (e: any) { Alert.alert('Lỗi', e.message); }
    };

    const handleDelete = (fb: Feedback) => {
        Alert.alert('Xóa đánh giá', 'Xóa đánh giá này?', [
            { text: 'Hủy', style: 'cancel' },
            {
                text: 'Xóa', style: 'destructive',
                onPress: () => deleteDoc(doc(db, 'feedback', fb.feedbackId))
            },
        ]);
    };

    const fmtDate = (ts: any) => {
        try { return format(ts?.toDate?.() ?? new Date(ts), 'dd/MM/yyyy HH:mm', { locale: vi }); }
        catch { return '---'; }
    };

    if (isLoading) return <View style={styles.loadCenter}><ActivityIndicator size="large" color={APP_COLORS.primary} /></View>;

    return (
        <View style={{ flex: 1, backgroundColor: '#F9FAFB' }}>
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()}>
                    <Text style={styles.backBtn}>←</Text>
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Đánh giá từ người thuê</Text>
                <View style={{ width: 36 }} />
            </View>

            <FlatList
                data={filtered}
                keyExtractor={(f) => f.feedbackId}
                contentContainerStyle={styles.list}
                showsVerticalScrollIndicator={false}
                refreshControl={
                    <RefreshControl refreshing={refreshing} onRefresh={() => setRefreshing(true)} tintColor={APP_COLORS.primary} />
                }
                ListHeaderComponent={
                    <View>
                        {/* Stats */}
                        <View style={styles.statsRow}>
                            <StatBox label="Tổng" value={stats.total} color="#6B7280" bg="#F3F4F6" />
                            <StatBox label="Chờ duyệt" value={stats.pending} color="#D97706" bg="#FFFBEB" />
                            <StatBox label="Đã duyệt" value={stats.approved} color="#16A34A" bg="#F0FDF4" />
                            <StatBox label="⭐ TB" value={stats.avgRating} color="#F59E0B" bg="#FFFBEB" />
                        </View>

                        {/* Filter */}
                        <View style={styles.filterRow}>
                            {FILTER_TABS.map((t) => (
                                <TouchableOpacity
                                    key={t.key}
                                    style={[styles.filterBtn, filter === t.key && styles.filterBtnActive]}
                                    onPress={() => setFilter(t.key as any)}
                                >
                                    <Text style={[styles.filterText, filter === t.key && styles.filterTextActive]}>
                                        {t.label}
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </View>
                        <Text style={styles.resultCount}>{filtered.length} đánh giá</Text>
                    </View>
                }
                ListEmptyComponent={
                    <View style={styles.empty}>
                        <Text style={{ fontSize: 40 }}>⭐</Text>
                        <Text style={styles.emptyTitle}>Chưa có đánh giá nào</Text>
                    </View>
                }
                renderItem={({ item }) => (
                    <View style={[styles.card, !item.isApproved && styles.cardPending]}>
                        {/* Card header */}
                        <View style={styles.cardHeader}>
                            <View style={styles.avatarBox}>
                                <Text style={styles.avatarText}>
                                    {item.isAnonymous ? '?' : '👤'}
                                </Text>
                            </View>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.cardUser}>
                                    {item.isAnonymous ? 'Ẩn danh' : `Người thuê`}
                                </Text>
                                <Text style={styles.cardDate}>{fmtDate(item.createdAt)}</Text>
                            </View>
                            {!item.isApproved ? (
                                <View style={styles.pendingBadge}>
                                    <Text style={styles.pendingText}>Chờ duyệt</Text>
                                </View>
                            ) : (
                                <View style={styles.approvedBadge}>
                                    <Text style={styles.approvedText}>✓ Đã duyệt</Text>
                                </View>
                            )}
                        </View>

                        {/* Sao tổng */}
                        <View style={styles.ratingRow}>
                            <Stars value={item.rating} size={22} />
                            <Text style={styles.ratingNum}>{item.rating}/5</Text>
                        </View>

                        {/* Sao chi tiết */}
                        <View style={styles.detailRatings}>
                            {item.cleanlinessRating > 0 && (
                                <View style={styles.detailRow}>
                                    <Text style={styles.detailLabel}>Sạch sẽ</Text>
                                    <Stars value={item.cleanlinessRating} size={12} />
                                </View>
                            )}
                            {item.serviceRating > 0 && (
                                <View style={styles.detailRow}>
                                    <Text style={styles.detailLabel}>Dịch vụ</Text>
                                    <Stars value={item.serviceRating} size={12} />
                                </View>
                            )}
                            {item.managementRating > 0 && (
                                <View style={styles.detailRow}>
                                    <Text style={styles.detailLabel}>Quản lý</Text>
                                    <Stars value={item.managementRating} size={12} />
                                </View>
                            )}
                        </View>

                        {/* Nhận xét */}
                        <Text style={styles.comment}>"{item.comment}"</Text>

                        {/* Hành động */}
                        <View style={styles.cardActions}>
                            {!item.isApproved && (
                                <TouchableOpacity
                                    style={styles.approveBtn}
                                    onPress={() => handleApprove(item)}
                                >
                                    <Text style={styles.approveBtnText}>✓ Duyệt</Text>
                                </TouchableOpacity>
                            )}
                            <TouchableOpacity
                                style={styles.deleteBtn}
                                onPress={() => handleDelete(item)}
                            >
                                <Text style={styles.deleteBtnText}>🗑️ Xóa</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                )}
            />
        </View>
    );
}

function StatBox({ label, value, color, bg }: any) {
    return (
        <View style={[stStyles.box, { backgroundColor: bg }]}>
            <Text style={[stStyles.val, { color }]}>{value}</Text>
            <Text style={stStyles.lbl}>{label}</Text>
        </View>
    );
}
const stStyles = StyleSheet.create({
    box: { flex: 1, alignItems: 'center', borderRadius: 10, paddingVertical: 10 },
    val: { fontSize: 18, fontFamily: FONTS.bold },
    lbl: { fontSize: 10, color: APP_COLORS.textMuted, marginTop: 2, textAlign: 'center' },
});

const styles = StyleSheet.create({
    loadCenter: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    header: {
        flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
        backgroundColor: '#FFFFFF', paddingHorizontal: 16,
        paddingTop: 56, paddingBottom: 14,
        borderBottomWidth: 1, borderBottomColor: '#E5E7EB',
    },
    backBtn: { fontSize: 22, color: APP_COLORS.primary, width: 36 },
    headerTitle: { fontSize: 17, fontFamily: FONTS.bold, color: APP_COLORS.text },
    list: { padding: 16, paddingBottom: 40 },

    statsRow: { flexDirection: 'row', gap: 8, marginBottom: 14 },
    filterRow: { flexDirection: 'row', gap: 8, marginBottom: 10 },
    filterBtn: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E5E7EB' },
    filterBtnActive: { backgroundColor: '#F59E0B', borderColor: '#F59E0B' },
    filterText: { fontSize: 13, color: APP_COLORS.textMuted },
    filterTextActive: { color: '#FFFFFF', fontFamily: FONTS.semiBold },
    resultCount: { fontSize: 13, color: APP_COLORS.textMuted, marginBottom: 8 },

    empty: { alignItems: 'center', paddingTop: 60, gap: 8 },
    emptyTitle: { fontSize: 16, fontFamily: FONTS.semiBold, color: APP_COLORS.text },

    card: {
        backgroundColor: '#FFFFFF', borderRadius: 14, padding: 14,
        marginBottom: 10, elevation: 2,
    },
    cardPending: { borderWidth: 1.5, borderColor: '#FDE68A' },

    cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 },
    avatarBox: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#F3F4F6', justifyContent: 'center', alignItems: 'center' },
    avatarText: { fontSize: 20 },
    cardUser: { fontSize: 14, fontFamily: FONTS.bold, color: APP_COLORS.text },
    cardDate: { fontSize: 11, color: APP_COLORS.textMuted, marginTop: 1 },

    pendingBadge: { backgroundColor: '#FFFBEB', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4, borderWidth: 1, borderColor: '#FDE68A' },
    pendingText: { fontSize: 11, color: '#D97706', fontFamily: FONTS.bold },
    approvedBadge: { backgroundColor: '#F0FDF4', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 },
    approvedText: { fontSize: 11, color: '#16A34A', fontFamily: FONTS.bold },

    ratingRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
    ratingNum: { fontSize: 16, fontFamily: FONTS.bold, color: '#F59E0B' },

    detailRatings: { backgroundColor: '#FFFBEB', borderRadius: 8, padding: 10, marginBottom: 10, gap: 4 },
    detailRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    detailLabel: { fontSize: 12, color: APP_COLORS.textMuted },

    comment: { fontSize: 13, color: APP_COLORS.text, lineHeight: 20, fontStyle: 'italic', marginBottom: 12, backgroundColor: '#F9FAFB', borderRadius: 8, padding: 10 },

    cardActions: { flexDirection: 'row', gap: 8 },
    approveBtn: { flex: 1, backgroundColor: '#F0FDF4', borderRadius: 8, paddingVertical: 9, alignItems: 'center' },
    approveBtnText: { fontSize: 13, color: '#16A34A', fontFamily: FONTS.bold },
    deleteBtn: { flex: 1, backgroundColor: '#FEF2F2', borderRadius: 8, paddingVertical: 9, alignItems: 'center' },
    deleteBtnText: { fontSize: 13, color: '#DC2626', fontFamily: FONTS.bold },
});
