// src/screens/admin/services/ServiceRequestManageScreen.tsx
// Admin xem và duyệt yêu cầu dịch vụ từ tenant

import React, { useEffect, useState } from 'react';
import {
    View, Text, FlatList, TouchableOpacity, StyleSheet,
    Alert, ActivityIndicator, RefreshControl, TextInput, Modal,
} from 'react-native';
import {
    collection, query, onSnapshot,
    updateDoc, doc, serverTimestamp,
} from 'firebase/firestore';

import { db } from '../../../config/firebase';
import { APP_COLORS, FONTS } from '../../../config/constants';
import { useAppSelector } from '../../../store';

interface ServiceRequest {
    requestId: string;
    tenantId: string;
    roomId: string;
    serviceId: string;
    serviceName: string;
    serviceIcon: string;
    serviceType: string;
    unitPrice: number;
    unit: string;
    note: string;
    status: 'pending' | 'approved' | 'rejected';
    processedBy: string;
    processNote: string;
    createdAt: any;
}

const STATUS_CFG = {
    pending: { label: 'Chờ duyệt', color: '#D97706', bg: '#FFFBEB' },
    approved: { label: 'Đã duyệt', color: '#16A34A', bg: '#F0FDF4' },
    rejected: { label: 'Từ chối', color: '#DC2626', bg: '#FEF2F2' },
};

const FILTER_TABS = [
    { key: 'pending', label: 'Chờ duyệt' },
    { key: 'approved', label: 'Đã duyệt' },
    { key: 'rejected', label: 'Từ chối' },
    { key: 'all', label: 'Tất cả' },
];

export default function ServiceRequestManageScreen({ navigation }: any) {
    const { user } = useAppSelector((s) => s.auth);
    const [requests, setRequests] = useState<ServiceRequest[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [filter, setFilter] = useState<string>('pending');

    // Modal phản hồi
    const [showModal, setShowModal] = useState(false);
    const [selected, setSelected] = useState<ServiceRequest | null>(null);
    const [processNote, setProcessNote] = useState('');
    const [isSaving, setIsSaving] = useState(false);

    useEffect(() => {
        const q = query(collection(db, 'service_requests'));
        const unsub = onSnapshot(q, (snap) => {
            setRequests(snap.docs
                .map((d) => ({ requestId: d.id, ...d.data() } as ServiceRequest))
                .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0))
            );
            setIsLoading(false);
            setRefreshing(false);
        }, (err) => { console.error(err); setIsLoading(false); });
        return () => unsub();
    }, []);

    const filtered = filter === 'all' ? requests : requests.filter((r) => r.status === filter);

    const stats = {
        pending: requests.filter((r) => r.status === 'pending').length,
        approved: requests.filter((r) => r.status === 'approved').length,
        rejected: requests.filter((r) => r.status === 'rejected').length,
    };

    const openProcess = (req: ServiceRequest) => {
        setSelected(req);
        setProcessNote('');
        setShowModal(true);
    };

    const handleProcess = async (status: 'approved' | 'rejected') => {
        if (!selected) return;
        setIsSaving(true);
        try {
            await updateDoc(doc(db, 'service_requests', selected.requestId), {
                status,
                processedBy: user!.uid,
                processNote: processNote.trim(),
                updatedAt: serverTimestamp(),
            });
            setShowModal(false);
            Alert.alert(
                status === 'approved' ? '✅ Đã duyệt' : '❌ Đã từ chối',
                `Yêu cầu "${selected.serviceName}" ${status === 'approved' ? 'đã được chấp nhận' : 'đã bị từ chối'}.`
            );
        } catch (e: any) {
            Alert.alert('Lỗi', e.message);
        } finally {
            setIsSaving(false);
        }
    };

    const amtFmt = (n: number) => n.toLocaleString('vi-VN') + '₫';

    if (isLoading) return (
        <View style={styles.loadCenter}>
            <ActivityIndicator size="large" color={APP_COLORS.primary} />
        </View>
    );

    return (
        <View style={{ flex: 1, backgroundColor: '#F9FAFB' }}>
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
                    <Text style={styles.backBtnText}>←</Text>
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Yêu cầu dịch vụ</Text>
                <View style={{ width: 36 }} />
            </View>

            {/* Stats */}
            <View style={styles.statsRow}>
                <StatBox label="Chờ duyệt" value={stats.pending} color="#D97706" bg="#FFFBEB" />
                <StatBox label="Đã duyệt" value={stats.approved} color="#16A34A" bg="#F0FDF4" />
                <StatBox label="Từ chối" value={stats.rejected} color="#DC2626" bg="#FEF2F2" />
                <StatBox label="Tổng" value={requests.length} color="#6B7280" bg="#F3F4F6" />
            </View>

            {/* Filter tabs */}
            <View style={styles.filterRow}>
                {FILTER_TABS.map((t) => (
                    <TouchableOpacity
                        key={t.key}
                        style={[styles.filterBtn, filter === t.key && styles.filterBtnActive]}
                        onPress={() => setFilter(t.key)}
                    >
                        <Text style={[styles.filterText, filter === t.key && styles.filterTextActive]}>
                            {t.label}
                        </Text>
                    </TouchableOpacity>
                ))}
            </View>

            <FlatList
                data={filtered}
                keyExtractor={(r) => r.requestId}
                contentContainerStyle={styles.list}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => setRefreshing(true)} tintColor={APP_COLORS.primary} />}
                ListEmptyComponent={
                    <View style={styles.empty}>
                        <Text style={{ fontSize: 40 }}>📋</Text>
                        <Text style={styles.emptyTitle}>Không có yêu cầu nào</Text>
                    </View>
                }
                renderItem={({ item }) => {
                    const cfg = STATUS_CFG[item.status] ?? STATUS_CFG.pending;
                    return (
                        <TouchableOpacity
                            style={styles.card}
                            onPress={() => item.status === 'pending' && openProcess(item)}
                            activeOpacity={item.status === 'pending' ? 0.8 : 1}
                        >
                            <View style={styles.cardHeader}>
                                <Text style={styles.cardIcon}>{item.serviceIcon}</Text>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.cardName}>{item.serviceName}</Text>
                                    <Text style={styles.cardPrice}>{amtFmt(item.unitPrice)} / {item.unit}</Text>
                                </View>
                                <View style={[styles.statusBadge, { backgroundColor: cfg.bg }]}>
                                    <Text style={[styles.statusText, { color: cfg.color }]}>{cfg.label}</Text>
                                </View>
                            </View>

                            <View style={styles.cardInfo}>
                                <Text style={styles.cardInfoText}>👤 Tenant: {item.tenantId.slice(0, 10)}...</Text>
                                <Text style={styles.cardInfoText}>🚪 Phòng: {item.roomId.slice(0, 10)}...</Text>
                                <Text style={styles.cardInfoText}>📅 {item.createdAt?.toDate?.().toLocaleDateString('vi-VN') ?? '---'}</Text>
                            </View>

                            {item.note ? (
                                <View style={styles.noteBox}>
                                    <Text style={styles.noteText}>📝 {item.note}</Text>
                                </View>
                            ) : null}

                            {item.processNote ? (
                                <View style={[styles.noteBox, { backgroundColor: '#F3F4F6' }]}>
                                    <Text style={styles.noteText}>💬 Phản hồi: {item.processNote}</Text>
                                </View>
                            ) : null}

                            {item.status === 'pending' && (
                                <View style={styles.actionHint}>
                                    <Text style={styles.actionHintText}>Nhấn để xem xét yêu cầu →</Text>
                                </View>
                            )}
                        </TouchableOpacity>
                    );
                }}
            />

            {/* Modal duyệt/từ chối */}
            <Modal visible={showModal} animationType="slide" transparent onRequestClose={() => setShowModal(false)}>
                <View style={styles.modalOverlay}>
                    <View style={styles.modalBox}>
                        <View style={styles.modalHeader}>
                            <Text style={styles.modalTitle}>Xem xét yêu cầu</Text>
                            <TouchableOpacity onPress={() => setShowModal(false)}>
                                <Text style={styles.modalClose}>✕</Text>
                            </TouchableOpacity>
                        </View>

                        {selected && (
                            <>
                                <View style={styles.modalInfo}>
                                    <Text style={{ fontSize: 32 }}>{selected.serviceIcon}</Text>
                                    <View style={{ flex: 1 }}>
                                        <Text style={styles.modalServiceName}>{selected.serviceName}</Text>
                                        <Text style={styles.modalServicePrice}>{amtFmt(selected.unitPrice)} / {selected.unit}</Text>
                                    </View>
                                </View>

                                {selected.note ? (
                                    <View style={styles.modalNoteDisplay}>
                                        <Text style={styles.modalNoteLabel}>Ghi chú từ người thuê:</Text>
                                        <Text style={styles.modalNoteText}>{selected.note}</Text>
                                    </View>
                                ) : null}

                                <Text style={styles.processNoteLabel}>Phản hồi (tùy chọn)</Text>
                                <TextInput
                                    style={styles.processNoteInput}
                                    value={processNote}
                                    onChangeText={setProcessNote}
                                    placeholder="Nhập lý do hoặc ghi chú thêm..."
                                    placeholderTextColor={APP_COLORS.textMuted}
                                    multiline
                                    numberOfLines={3}
                                    textAlignVertical="top"
                                />

                                <View style={styles.modalBtns}>
                                    <TouchableOpacity
                                        style={[styles.rejectBtn, isSaving && { opacity: 0.6 }]}
                                        onPress={() => handleProcess('rejected')}
                                        disabled={isSaving}
                                    >
                                        <Text style={styles.rejectBtnText}>❌ Từ chối</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        style={[styles.approveBtn, isSaving && { opacity: 0.6 }]}
                                        onPress={() => handleProcess('approved')}
                                        disabled={isSaving}
                                    >
                                        {isSaving
                                            ? <ActivityIndicator color="#fff" />
                                            : <Text style={styles.approveBtnText}>✅ Duyệt</Text>
                                        }
                                    </TouchableOpacity>
                                </View>
                            </>
                        )}
                    </View>
                </View>
            </Modal>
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
    box: { flex: 1, alignItems: 'center', borderRadius: 10, paddingVertical: 10, margin: 4 },
    val: { fontSize: 20, fontFamily: FONTS.bold },
    lbl: { fontSize: 10, color: APP_COLORS.textMuted, marginTop: 2, textAlign: 'center' },
});

const styles = StyleSheet.create({
    loadCenter: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    header: {
        flexDirection: 'row', alignItems: 'center',
        backgroundColor: '#FFFFFF', paddingHorizontal: 16,
        paddingTop: 56, paddingBottom: 14,
        borderBottomWidth: 1, borderBottomColor: '#E5E7EB',
    },
    backBtn: { width: 36 },
    backBtnText: { fontSize: 22, color: APP_COLORS.primary },
    headerTitle: { flex: 1, fontSize: 17, fontFamily: FONTS.bold, color: APP_COLORS.text, textAlign: 'center' },
    statsRow: { flexDirection: 'row', backgroundColor: '#FFFFFF', paddingVertical: 8, paddingHorizontal: 8, borderBottomWidth: 1, borderBottomColor: '#E5E7EB' },
    filterRow: { flexDirection: 'row', backgroundColor: '#FFFFFF', paddingHorizontal: 12, paddingBottom: 10, gap: 8, flexWrap: 'wrap' },
    filterBtn: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 20, backgroundColor: '#F3F4F6' },
    filterBtnActive: { backgroundColor: APP_COLORS.primary },
    filterText: { fontSize: 12, color: APP_COLORS.textMuted, fontFamily: FONTS.semiBold },
    filterTextActive: { color: '#FFFFFF' },
    list: { padding: 16, paddingBottom: 40 },
    empty: { alignItems: 'center', paddingTop: 60, gap: 10 },
    emptyTitle: { fontSize: 16, fontFamily: FONTS.semiBold, color: APP_COLORS.text },
    card: { backgroundColor: '#FFFFFF', borderRadius: 14, padding: 14, marginBottom: 10, elevation: 2 },
    cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
    cardIcon: { fontSize: 30, width: 40, textAlign: 'center' },
    cardName: { fontSize: 15, fontFamily: FONTS.bold, color: APP_COLORS.text },
    cardPrice: { fontSize: 13, color: APP_COLORS.primary, fontFamily: FONTS.semiBold, marginTop: 2 },
    statusBadge: { borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 },
    statusText: { fontSize: 11, fontFamily: FONTS.bold },
    cardInfo: { backgroundColor: '#F9FAFB', borderRadius: 8, padding: 10, gap: 4, marginBottom: 8 },
    cardInfoText: { fontSize: 12, color: APP_COLORS.textMuted },
    noteBox: { backgroundColor: '#FFFBEB', borderRadius: 8, padding: 10, marginBottom: 6 },
    noteText: { fontSize: 13, color: APP_COLORS.text },
    actionHint: { alignItems: 'flex-end' },
    actionHintText: { fontSize: 12, color: APP_COLORS.primary, fontFamily: FONTS.semiBold },

    modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
    modalBox: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, paddingBottom: 40 },
    modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
    modalTitle: { fontSize: 18, fontFamily: FONTS.bold, color: APP_COLORS.text },
    modalClose: { fontSize: 20, color: APP_COLORS.textMuted },
    modalInfo: { flexDirection: 'row', gap: 12, alignItems: 'center', backgroundColor: '#F9FAFB', borderRadius: 12, padding: 14, marginBottom: 14 },
    modalServiceName: { fontSize: 16, fontFamily: FONTS.bold, color: APP_COLORS.text },
    modalServicePrice: { fontSize: 14, color: APP_COLORS.primary, fontFamily: FONTS.semiBold, marginTop: 2 },
    modalNoteDisplay: { backgroundColor: '#FFFBEB', borderRadius: 8, padding: 10, marginBottom: 12 },
    modalNoteLabel: { fontSize: 12, fontFamily: FONTS.semiBold, color: APP_COLORS.textMuted, marginBottom: 4 },
    modalNoteText: { fontSize: 13, color: APP_COLORS.text },
    processNoteLabel: { fontSize: 13, fontFamily: FONTS.semiBold, color: APP_COLORS.text, marginBottom: 8 },
    processNoteInput: { borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 10, padding: 12, fontSize: 14, minHeight: 80, backgroundColor: '#FAFAFA', marginBottom: 16 },
    modalBtns: { flexDirection: 'row', gap: 12 },
    rejectBtn: { flex: 1, backgroundColor: '#FEF2F2', borderRadius: 12, paddingVertical: 14, alignItems: 'center', borderWidth: 1, borderColor: '#FECACA' },
    rejectBtnText: { fontSize: 14, fontFamily: FONTS.bold, color: '#DC2626' },
    approveBtn: { flex: 1, backgroundColor: APP_COLORS.primary, borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
    approveBtnText: { fontSize: 14, fontFamily: FONTS.bold, color: '#FFFFFF' },
});
