// src/screens/admin/incidents/IncidentManageScreen.tsx

import React, { useEffect, useState } from 'react';
import {
    View, Text, FlatList, TouchableOpacity, StyleSheet,
    Alert, Modal, TextInput, ScrollView,
    ActivityIndicator, Image, RefreshControl,
} from 'react-native';
import {
    collection, query,
    onSnapshot, updateDoc, doc, addDoc, serverTimestamp,
} from 'firebase/firestore';
import { format } from 'date-fns';
import { vi } from 'date-fns/locale';

import { db } from '../../../config/firebase';
import { COLLECTIONS, APP_COLORS, FONTS } from '../../../config/constants';
import { Incident } from '../../../types';
import { useAppSelector } from '../../../store';

const STATUS_CFG: Record<Incident['status'], { label: string; color: string; bg: string }> = {
    pending: { label: 'Chờ xử lý', color: '#DC2626', bg: '#FEF2F2' },
    assigned: { label: 'Đã phân công', color: '#D97706', bg: '#FFFBEB' },
    in_progress: { label: 'Đang sửa', color: '#2563EB', bg: '#EFF6FF' },
    resolved: { label: 'Đã xong', color: '#16A34A', bg: '#F0FDF4' },
    cancelled: { label: 'Đã hủy', color: '#6B7280', bg: '#F3F4F6' },
};

const SEVERITY_CFG: Record<Incident['severity'], { label: string; color: string }> = {
    low: { label: 'Nhẹ', color: '#16A34A' },
    medium: { label: 'Trung bình', color: '#D97706' },
    high: { label: 'Nghiêm trọng', color: '#F97316' },
    critical: { label: 'Khẩn cấp', color: '#DC2626' },
};

const TYPE_LABEL: Record<Incident['type'], string> = {
    electrical: '⚡ Điện',
    plumbing: '💧 Nước',
    furniture: '🪑 Nội thất',
    security: '🔒 An ninh',
    other: '⚙️ Khác',
};

const STATUS_FILTERS = [
    { key: 'all' as const, label: 'Tất cả' },
    { key: 'pending' as const, label: 'Chờ xử lý' },
    { key: 'in_progress' as const, label: 'Đang sửa' },
    { key: 'resolved' as const, label: 'Đã xong' },
];

export default function IncidentManageScreen({ navigation }: any) {
    const { user } = useAppSelector((s) => s.auth);

    const [incidents, setIncidents] = useState<Incident[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [filterStatus, setFilterStatus] = useState<Incident['status'] | 'all'>('all');
    const [selected, setSelected] = useState<Incident | null>(null);
    const [showDetail, setShowDetail] = useState(false);
    const [resolveNote, setResolveNote] = useState('');
    const [actualCost, setActualCost] = useState('');
    const [saving, setSaving] = useState(false);

    // FIX: Bỏ filter buildingId → hiện tất cả sự cố
    useEffect(() => {
        const q = query(collection(db, COLLECTIONS.INCIDENTS));

        const unsub = onSnapshot(
            q,
            (snap) => {
                const data = snap.docs
                    .map((d) => ({ incidentId: d.id, ...d.data() } as Incident))
                    .sort((a, b) => {
                        const sevOrder = { critical: 0, high: 1, medium: 2, low: 3 };
                        if (a.status === 'pending' && b.status !== 'pending') return -1;
                        if (b.status === 'pending' && a.status !== 'pending') return 1;
                        return (sevOrder[a.severity] ?? 4) - (sevOrder[b.severity] ?? 4);
                    });
                setIncidents(data);
                setIsLoading(false);
                setRefreshing(false);
            },
            (error) => {
                console.error('IncidentManage error:', error.message);
                setIsLoading(false);
                setRefreshing(false);
            }
        );

        return () => unsub();
    }, []);

    const filtered = incidents.filter(
        (i) => filterStatus === 'all' || i.status === filterStatus
    );

    const stats = {
        total: incidents.length,
        pending: incidents.filter((i) => i.status === 'pending').length,
        inProgress: incidents.filter((i) => i.status === 'in_progress').length,
        resolved: incidents.filter((i) => i.status === 'resolved').length,
        critical: incidents.filter((i) => i.severity === 'critical').length,
    };

    const fmtDate = (ts: any) => {
        try { return format(ts?.toDate?.() ?? new Date(ts), 'HH:mm dd/MM/yyyy', { locale: vi }); }
        catch { return '---'; }
    };

    const openDetail = (inc: Incident) => {
        setSelected(inc);
        setResolveNote(inc.resolvedNote || '');
        setActualCost(inc.actualCost ? String(inc.actualCost) : '');
        setShowDetail(true);
    };

    const changeStatus = async (inc: Incident, newStatus: Incident['status']) => {
        const updates: any = { status: newStatus, updatedAt: serverTimestamp() };

        if (newStatus === 'resolved') {
            if (!resolveNote.trim()) {
                Alert.alert('Thiếu thông tin', 'Nhập ghi chú xử lý trước khi đánh dấu xong.');
                return;
            }
            updates.resolvedAt = serverTimestamp();
            updates.resolvedNote = resolveNote.trim();
            updates.actualCost = Number(actualCost) || 0;
        }

        setSaving(true);
        try {
            await updateDoc(doc(db, COLLECTIONS.INCIDENTS, inc.incidentId), updates);

            if (newStatus === 'resolved') {
                await addDoc(collection(db, COLLECTIONS.NOTIFICATIONS), {
                    userId: inc.reportedBy,
                    senderId: user!.uid,
                    title: '✅ Sự cố đã được xử lý',
                    body: `"${inc.title}" đã được sửa xong.`,
                    type: 'incident',
                    refId: inc.incidentId,
                    refType: 'incident',
                    isRead: false,
                    readAt: null,
                    deepLink: '',
                    imageUrl: '',
                    priority: 'normal',
                    createdAt: serverTimestamp(),
                });
            }

            Alert.alert('✅ Đã cập nhật');
            setShowDetail(false);
        } catch (e: any) {
            Alert.alert('Lỗi', e.message);
        } finally {
            setSaving(false);
        }
    };

    const showStatusMenu = (inc: Incident) => {
        Alert.alert(
            'Đổi trạng thái',
            `"${inc.title}"`,
            [
                ...(inc.status !== 'in_progress' ? [{
                    text: '🔨 Bắt đầu xử lý',
                    onPress: () => changeStatus(inc, 'in_progress'),
                }] : []),
                ...(inc.status !== 'resolved' ? [{
                    text: '✅ Đánh dấu đã xong',
                    onPress: () => { setSelected(inc); setShowDetail(true); },
                }] : []),
                {
                    text: '🗑️ Hủy sự cố',
                    style: 'destructive' as const,
                    onPress: () => changeStatus(inc, 'cancelled'),
                },
                { text: 'Đóng', style: 'cancel' as const },
            ]
        );
    };

    if (isLoading) {
        return (
            <View style={styles.loadCenter}>
                <ActivityIndicator size="large" color={APP_COLORS.primary} />
                <Text style={styles.loadText}>Đang tải sự cố...</Text>
            </View>
        );
    }

    return (
        <View style={{ flex: 1, backgroundColor: '#F9FAFB' }}>

            <View style={styles.topBar}>
                <TouchableOpacity onPress={() => navigation.goBack()}>
                    <Text style={styles.backBtn}>←</Text>
                </TouchableOpacity>
                <Text style={styles.pageTitle}>Sự cố & bảo trì</Text>
                <View style={{ width: 36 }} />
            </View>

            <FlatList
                data={filtered}
                keyExtractor={(i) => i.incidentId}
                contentContainerStyle={styles.list}
                showsVerticalScrollIndicator={false}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={() => setRefreshing(true)}
                        tintColor={APP_COLORS.primary}
                    />
                }
                ListHeaderComponent={() => (
                    <View>
                        <View style={styles.statsGrid}>
                            {[
                                { label: 'Tổng', value: stats.total, color: '#6B7280', bg: '#F9FAFB' },
                                { label: 'Chờ xử lý', value: stats.pending, color: '#DC2626', bg: '#FEF2F2' },
                                { label: 'Đang sửa', value: stats.inProgress, color: '#2563EB', bg: '#EFF6FF' },
                                { label: 'Đã xong', value: stats.resolved, color: '#16A34A', bg: '#F0FDF4' },
                            ].map((s) => (
                                <View key={s.label} style={[styles.statBox, { backgroundColor: s.bg }]}>
                                    <Text style={[styles.statNum, { color: s.color }]}>{s.value}</Text>
                                    <Text style={styles.statLabel}>{s.label}</Text>
                                </View>
                            ))}
                        </View>

                        {stats.critical > 0 && (
                            <View style={styles.criticalAlert}>
                                <Text style={{ fontSize: 20 }}>🚨</Text>
                                <Text style={styles.criticalText}>
                                    {stats.critical} sự cố khẩn cấp cần xử lý ngay!
                                </Text>
                            </View>
                        )}

                        <View style={styles.filterRow}>
                            {STATUS_FILTERS.map((f) => (
                                <TouchableOpacity
                                    key={f.key}
                                    style={[styles.filterBtn, filterStatus === f.key && styles.filterBtnActive]}
                                    onPress={() => setFilterStatus(f.key)}
                                >
                                    <Text style={[styles.filterText, filterStatus === f.key && styles.filterTextActive]}>
                                        {f.label}
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </View>
                        <Text style={styles.resultCount}>{filtered.length} sự cố</Text>
                    </View>
                )}
                ListEmptyComponent={
                    <View style={styles.empty}>
                        <Text style={{ fontSize: 44 }}>🔧</Text>
                        <Text style={styles.emptyTitle}>Không có sự cố nào</Text>
                        <Text style={styles.emptySub}>Tất cả đang hoạt động bình thường</Text>
                    </View>
                }
                renderItem={({ item }) => {
                    const statusCfg = STATUS_CFG[item.status];
                    const severityCfg = SEVERITY_CFG[item.severity];
                    return (
                        <TouchableOpacity
                            style={[styles.card, item.severity === 'critical' && styles.cardCritical]}
                            onPress={() => openDetail(item)}
                            onLongPress={() => showStatusMenu(item)}
                            activeOpacity={0.85}
                        >
                            <View style={styles.cardHeader}>
                                <Text style={styles.cardCode}>{item.incidentCode}</Text>
                                <View style={[styles.badge, { backgroundColor: statusCfg.bg }]}>
                                    <Text style={[styles.badgeText, { color: statusCfg.color }]}>
                                        {statusCfg.label}
                                    </Text>
                                </View>
                            </View>
                            <Text style={styles.cardTitle} numberOfLines={2}>{item.title}</Text>
                            <View style={styles.infoRow}>
                                <Text style={styles.infoText}>{TYPE_LABEL[item.type]}</Text>
                                <Text style={[styles.severityText, { color: severityCfg.color }]}>
                                    ● {severityCfg.label}
                                </Text>
                                <Text style={styles.infoText}>{fmtDate(item.createdAt)}</Text>
                            </View>
                            {(item.images?.length ?? 0) > 0 && (
                                <View style={styles.thumbRow}>
                                    {item.images.slice(0, 3).map((uri, i) => (
                                        <Image key={i} source={{ uri }} style={styles.thumb} />
                                    ))}
                                    {item.images.length > 3 && (
                                        <View style={styles.thumbMore}>
                                            <Text style={styles.thumbMoreText}>+{item.images.length - 3}</Text>
                                        </View>
                                    )}
                                </View>
                            )}
                            <Text style={styles.holdHint}>Giữ để đổi trạng thái →</Text>
                        </TouchableOpacity>
                    );
                }}
            />

            {/* Modal chi tiết */}
            <Modal
                visible={showDetail}
                animationType="slide"
                presentationStyle="pageSheet"
                onRequestClose={() => setShowDetail(false)}
            >
                {selected && (
                    <View style={{ flex: 1, backgroundColor: '#F9FAFB' }}>
                        <View style={styles.modalHeader}>
                            <TouchableOpacity onPress={() => setShowDetail(false)}>
                                <Text style={styles.modalClose}>✕ Đóng</Text>
                            </TouchableOpacity>
                            <Text style={styles.modalTitle}>Chi tiết sự cố</Text>
                            <View style={{ width: 60 }} />
                        </View>

                        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 48 }}>

                            <View style={styles.detailSection}>
                                <Text style={styles.detailSectionTitle}>📋 Thông tin</Text>
                                {[
                                    { label: 'Tiêu đề', value: selected.title },
                                    { label: 'Mô tả', value: selected.description },
                                    { label: 'Loại', value: TYPE_LABEL[selected.type] },
                                    { label: 'Mức độ', value: SEVERITY_CFG[selected.severity].label },
                                    { label: 'Ngày báo', value: fmtDate(selected.createdAt) },
                                ].map(({ label, value }) => (
                                    <View key={label} style={styles.infoRowDetail}>
                                        <Text style={styles.infoLabelDetail}>{label}</Text>
                                        <Text style={styles.infoValueDetail}>{value || '---'}</Text>
                                    </View>
                                ))}
                            </View>

                            {(selected.images?.length ?? 0) > 0 && (
                                <View style={styles.detailSection}>
                                    <Text style={styles.detailSectionTitle}>📸 Ảnh minh chứng</Text>
                                    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                                        <View style={{ flexDirection: 'row', gap: 8 }}>
                                            {selected.images.map((uri, i) => (
                                                <Image key={i} source={{ uri }} style={styles.detailImg} />
                                            ))}
                                        </View>
                                    </ScrollView>
                                </View>
                            )}

                            {selected.status !== 'resolved' && selected.status !== 'cancelled' && (
                                <View style={styles.detailSection}>
                                    <Text style={styles.detailSectionTitle}>🔧 Xử lý</Text>

                                    {/* THÊM MỚI: Nút phân công bảo trì */}
                                    <TouchableOpacity
                                        style={[styles.actionBtn, { backgroundColor: '#EFF6FF', marginBottom: 8 }]}
                                        onPress={() => {
                                            setShowDetail(false);
                                            navigation.navigate('Maintenance', { incident: selected });
                                        }}
                                    >
                                        <Text style={[styles.actionBtnText, { color: APP_COLORS.primary }]}>
                                            👷 Phân công bảo trì
                                        </Text>
                                    </TouchableOpacity>

                                    <Text style={styles.fieldLabel}>Ghi chú xử lý</Text>
                                    <TextInput
                                        style={[styles.input, { height: 80, textAlignVertical: 'top' }]}
                                        value={resolveNote}
                                        onChangeText={setResolveNote}
                                        placeholder="Mô tả công việc đã làm..."
                                        placeholderTextColor={APP_COLORS.textMuted}
                                        multiline
                                    />

                                    <Text style={styles.fieldLabel}>Chi phí thực tế (₫)</Text>
                                    <TextInput
                                        style={styles.input}
                                        value={actualCost}
                                        onChangeText={setActualCost}
                                        keyboardType="numeric"
                                        placeholder="0"
                                        placeholderTextColor={APP_COLORS.textMuted}
                                    />

                                    <View style={{ gap: 10 }}>
                                        {selected.status === 'pending' && (
                                            <TouchableOpacity
                                                style={[styles.actionBtn, { backgroundColor: '#EFF6FF' }]}
                                                onPress={() => changeStatus(selected, 'in_progress')}
                                                disabled={saving}
                                            >
                                                <Text style={[styles.actionBtnText, { color: APP_COLORS.primary }]}>
                                                    🔨 Bắt đầu xử lý
                                                </Text>
                                            </TouchableOpacity>
                                        )}
                                        <TouchableOpacity
                                            style={[styles.actionBtn, { backgroundColor: '#F0FDF4' }]}
                                            onPress={() => changeStatus(selected, 'resolved')}
                                            disabled={saving}
                                        >
                                            {saving
                                                ? <ActivityIndicator size="small" color="#16A34A" />
                                                : <Text style={[styles.actionBtnText, { color: '#16A34A' }]}>
                                                    ✅ Đánh dấu đã xong
                                                </Text>
                                            }
                                        </TouchableOpacity>
                                    </View>
                                </View>
                            )}

                            {selected.resolvedNote ? (
                                <View style={styles.detailSection}>
                                    <Text style={styles.detailSectionTitle}>✅ Kết quả xử lý</Text>
                                    <Text style={{ fontSize: 14, color: APP_COLORS.text, lineHeight: 22 }}>
                                        {selected.resolvedNote}
                                    </Text>
                                </View>
                            ) : null}
                        </ScrollView>
                    </View>
                )}
            </Modal>
        </View>
    );
}

const styles = StyleSheet.create({
    loadCenter: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 12 },
    loadText: { fontSize: 14, color: APP_COLORS.textMuted },
    topBar: {
        flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
        backgroundColor: '#FFFFFF', paddingHorizontal: 16,
        paddingTop: 56, paddingBottom: 14,
        borderBottomWidth: 1, borderBottomColor: '#E5E7EB',
    },
    backBtn: { fontSize: 22, color: APP_COLORS.primary, width: 36 },
    pageTitle: { fontSize: 18, fontFamily: FONTS.bold, color: APP_COLORS.text },
    list: { padding: 16, paddingBottom: 40 },

    statsGrid: { flexDirection: 'row', gap: 8, marginBottom: 12 },
    statBox: { flex: 1, alignItems: 'center', borderRadius: 10, paddingVertical: 10 },
    statNum: { fontSize: 22, fontFamily: FONTS.bold },
    statLabel: { fontSize: 10, color: APP_COLORS.textMuted, marginTop: 2, textAlign: 'center' },

    criticalAlert: {
        backgroundColor: '#FEF2F2', borderRadius: 10,
        padding: 12, flexDirection: 'row', alignItems: 'center', gap: 8,
        borderWidth: 1, borderColor: '#FECACA', marginBottom: 12,
    },
    criticalText: { fontSize: 13, color: '#991B1B', fontFamily: FONTS.semiBold, flex: 1 },

    filterRow: { flexDirection: 'row', gap: 8, marginBottom: 10, flexWrap: 'wrap' },
    filterBtn: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 20, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E5E7EB' },
    filterBtnActive: { backgroundColor: APP_COLORS.primary, borderColor: APP_COLORS.primary },
    filterText: { fontSize: 13, color: APP_COLORS.textMuted },
    filterTextActive: { color: '#FFFFFF', fontFamily: FONTS.semiBold },
    resultCount: { fontSize: 13, color: APP_COLORS.textMuted, marginBottom: 8 },

    empty: { alignItems: 'center', marginTop: 60, gap: 10 },
    emptyTitle: { fontSize: 17, fontFamily: FONTS.semiBold, color: APP_COLORS.text },
    emptySub: { fontSize: 13, color: APP_COLORS.textMuted },

    card: { backgroundColor: '#FFFFFF', borderRadius: 14, padding: 14, marginBottom: 10, elevation: 2 },
    cardCritical: { borderWidth: 1.5, borderColor: '#FECACA' },
    cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
    cardCode: { fontSize: 12, color: APP_COLORS.textMuted, fontFamily: FONTS.semiBold },
    badge: { borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
    badgeText: { fontSize: 11, fontFamily: FONTS.semiBold },
    cardTitle: { fontSize: 15, fontFamily: FONTS.bold, color: APP_COLORS.text, marginBottom: 8 },
    infoRow: { flexDirection: 'row', gap: 12, marginBottom: 8, flexWrap: 'wrap' },
    infoText: { fontSize: 12, color: APP_COLORS.textMuted },
    severityText: { fontSize: 12, fontFamily: FONTS.semiBold },
    thumbRow: { flexDirection: 'row', gap: 6, marginBottom: 6 },
    thumb: { width: 56, height: 42, borderRadius: 6, backgroundColor: '#F3F4F6' },
    thumbMore: { width: 56, height: 42, borderRadius: 6, backgroundColor: '#F3F4F6', justifyContent: 'center', alignItems: 'center' },
    thumbMoreText: { fontSize: 13, color: APP_COLORS.textMuted, fontFamily: FONTS.semiBold },
    holdHint: { fontSize: 11, color: APP_COLORS.textMuted, fontStyle: 'italic', textAlign: 'right' },

    modalHeader: {
        flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
        backgroundColor: '#FFFFFF', paddingHorizontal: 16,
        paddingTop: 56, paddingBottom: 14,
        borderBottomWidth: 1, borderBottomColor: '#E5E7EB',
    },
    modalClose: { fontSize: 14, color: APP_COLORS.textMuted },
    modalTitle: { fontSize: 17, fontFamily: FONTS.bold, color: APP_COLORS.text },

    detailSection: { backgroundColor: '#FFFFFF', borderRadius: 14, padding: 16, marginBottom: 14, elevation: 2 },
    detailSectionTitle: {
        fontSize: 14, fontFamily: FONTS.bold, color: APP_COLORS.text,
        marginBottom: 12, paddingLeft: 10,
        borderLeftWidth: 3, borderLeftColor: APP_COLORS.primary,
    },
    infoRowDetail: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8, borderBottomWidth: 0.5, borderColor: '#F3F4F6' },
    infoLabelDetail: { fontSize: 13, color: APP_COLORS.textMuted, flex: 1 },
    infoValueDetail: { fontSize: 13, fontFamily: FONTS.semiBold, color: APP_COLORS.text, flex: 1.5, textAlign: 'right' },
    detailImg: { width: 120, height: 90, borderRadius: 8, backgroundColor: '#F3F4F6' },

    fieldLabel: { fontSize: 13, fontFamily: FONTS.semiBold, color: APP_COLORS.text, marginBottom: 6 },
    input: {
        borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 9,
        paddingHorizontal: 12, paddingVertical: 11,
        fontSize: 14, color: APP_COLORS.text, marginBottom: 14,
    },
    actionBtn: { borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
    actionBtnText: { fontSize: 14, fontFamily: FONTS.bold },
});
