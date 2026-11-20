// src/screens/admin/incidents/MaintenanceScreen.tsx
// Màn hình phân công bảo trì cho 1 sự cố

import React, { useState, useEffect } from 'react';
import {
    View, Text, TextInput, TouchableOpacity, StyleSheet,
    ScrollView, Alert, ActivityIndicator, FlatList, Modal,
} from 'react-native';
import {
    collection, query, where, getDocs, addDoc,
    updateDoc, doc, onSnapshot, serverTimestamp, Timestamp,
} from 'firebase/firestore';
import { format } from 'date-fns';
import { vi } from 'date-fns/locale';

import { db } from '../../../config/firebase';
import { COLLECTIONS, APP_COLORS, FONTS } from '../../../config/constants';
import { useAppSelector } from '../../../store';
import { Incident } from '../../../types';

// ── Types ─────────────────────────────────────────────────
interface Maintenance {
    maintId: string;
    incidentId: string;
    roomId: string;
    buildingId: string;
    assignedTo: string;
    assignedToName: string;
    assignedBy: string;
    scheduledAt: any;
    startedAt: any | null;
    completedAt: any | null;
    estimatedDuration: number;
    actualDuration: number;
    laborCost: number;
    materialCost: number;
    totalCost: number;
    status: 'scheduled' | 'in_progress' | 'done' | 'cancelled';
    workReport: string;
    afterImages: string[];
    rating: number;
    createdAt: any;
    updatedAt: any;
}

interface Staff {
    uid: string;
    displayName: string;
    email: string;
    phone: string;
    role: string;
}

const STATUS_CFG = {
    scheduled: { label: 'Đã lên lịch', color: '#2563EB', bg: '#EFF6FF' },
    in_progress: { label: 'Đang sửa', color: '#D97706', bg: '#FFFBEB' },
    done: { label: 'Hoàn thành', color: '#16A34A', bg: '#F0FDF4' },
    cancelled: { label: 'Đã hủy', color: '#6B7280', bg: '#F3F4F6' },
};

export default function MaintenanceScreen({ navigation, route }: any) {
    const incident: Incident = route.params?.incident;
    const { user } = useAppSelector((s) => s.auth);

    const [maintenances, setMaintenances] = useState<Maintenance[]>([]);
    const [staffList, setStaffList] = useState<Staff[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [showAssignForm, setShowAssignForm] = useState(false);
    const [isSaving, setIsSaving] = useState(false);

    // Form state
    const [selectedStaff, setSelectedStaff] = useState<Staff | null>(null);
    const [scheduledDate, setScheduledDate] = useState('');
    const [scheduledTime, setScheduledTime] = useState('08:00');
    const [estimatedDuration, setEstimatedDuration] = useState('60');
    const [laborCost, setLaborCost] = useState('');
    const [materialCost, setMaterialCost] = useState('');
    const [showStaffPicker, setShowStaffPicker] = useState(false);

    // Lắng nghe danh sách phân công của sự cố này
    useEffect(() => {
        if (!incident?.incidentId) return;
        const q = query(
            collection(db, 'maintenance'),
            where('incidentId', '==', incident.incidentId)
        );
        const unsub = onSnapshot(q, (snap) => {
            const data = snap.docs
                .map((d) => ({ maintId: d.id, ...d.data() } as Maintenance))
                .sort((a, b) => {
                    const tA = a.createdAt?.toMillis?.() ?? 0;
                    const tB = b.createdAt?.toMillis?.() ?? 0;
                    return tB - tA;
                });
            setMaintenances(data);
            setIsLoading(false);
        }, (err) => { console.error('Maintenance error:', err); setIsLoading(false); });
        return () => unsub();
    }, [incident?.incidentId]);

    // Lấy danh sách nhân viên (admin + owner)
    useEffect(() => {
        getDocs(query(collection(db, COLLECTIONS.USERS))).then((snap) => {
            setStaffList(snap.docs.map((d) => ({ uid: d.id, ...d.data() } as Staff)));
        });
    }, []);

    // Tạo phân công mới
    const handleAssign = async () => {
        if (!selectedStaff) { Alert.alert('Thiếu thông tin', 'Chọn người phụ trách.'); return; }
        if (!scheduledDate) { Alert.alert('Thiếu thông tin', 'Nhập ngày dự kiến (vd: 2026-04-20).'); return; }

        const laborNum = Number(laborCost) || 0;
        const materialNum = Number(materialCost) || 0;

        let scheduledAt: Timestamp;
        try {
            const dt = new Date(`${scheduledDate}T${scheduledTime}:00`);
            if (isNaN(dt.getTime())) throw new Error();
            scheduledAt = Timestamp.fromDate(dt);
        } catch {
            Alert.alert('Ngày không hợp lệ', 'Nhập đúng định dạng: YYYY-MM-DD');
            return;
        }

        setIsSaving(true);
        try {
            await addDoc(collection(db, 'maintenance'), {
                incidentId: incident.incidentId,
                roomId: incident.roomId ?? '',
                buildingId: incident.buildingId ?? '',
                assignedTo: selectedStaff.uid,
                assignedToName: selectedStaff.displayName,
                assignedBy: user!.uid,
                scheduledAt,
                startedAt: null,
                completedAt: null,
                estimatedDuration: Number(estimatedDuration) || 60,
                actualDuration: 0,
                laborCost: laborNum,
                materialCost: materialNum,
                totalCost: laborNum + materialNum,
                status: 'scheduled',
                workReport: '',
                afterImages: [],
                rating: 0,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
            });

            // Cập nhật incident → assigned
            await updateDoc(doc(db, COLLECTIONS.INCIDENTS, incident.incidentId), {
                status: 'assigned',
                updatedAt: serverTimestamp(),
            });

            Alert.alert('✅ Đã phân công', `Đã phân công cho ${selectedStaff.displayName}`);
            setShowAssignForm(false);
            resetForm();
        } catch (e: any) {
            Alert.alert('❌ Lỗi', e.message);
        } finally {
            setIsSaving(false);
        }
    };

    const resetForm = () => {
        setSelectedStaff(null);
        setScheduledDate('');
        setScheduledTime('08:00');
        setEstimatedDuration('60');
        setLaborCost('');
        setMaterialCost('');
    };

    // Cập nhật trạng thái phân công
    const updateStatus = (maint: Maintenance, newStatus: Maintenance['status']) => {
        Alert.alert('Cập nhật trạng thái', `Đổi thành "${STATUS_CFG[newStatus].label}"?`, [
            { text: 'Hủy', style: 'cancel' },
            {
                text: 'Xác nhận',
                onPress: async () => {
                    const updates: any = { status: newStatus, updatedAt: serverTimestamp() };
                    if (newStatus === 'in_progress') updates.startedAt = serverTimestamp();
                    if (newStatus === 'done') updates.completedAt = serverTimestamp();
                    await updateDoc(doc(db, 'maintenance', maint.maintId), updates);

                    // Sync incident status
                    if (newStatus === 'done') {
                        await updateDoc(doc(db, COLLECTIONS.INCIDENTS, incident.incidentId), {
                            status: 'resolved', updatedAt: serverTimestamp(),
                        });
                    }
                },
            },
        ]);
    };

    const fmtDate = (ts: any) => {
        try { return format(ts?.toDate?.() ?? new Date(ts), 'HH:mm dd/MM/yyyy', { locale: vi }); }
        catch { return '---'; }
    };

    if (isLoading) {
        return (
            <View style={styles.loadCenter}>
                <ActivityIndicator size="large" color={APP_COLORS.primary} />
            </View>
        );
    }

    return (
        <View style={{ flex: 1, backgroundColor: '#F9FAFB' }}>
            {/* Header */}
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()}>
                    <Text style={styles.backBtn}>←</Text>
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Phân công bảo trì</Text>
                <TouchableOpacity
                    style={styles.addBtn}
                    onPress={() => setShowAssignForm(true)}
                >
                    <Text style={styles.addBtnText}>+ Phân công</Text>
                </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
                {/* Thông tin sự cố */}
                <View style={styles.incidentCard}>
                    <Text style={styles.incidentCode}>{incident?.incidentCode}</Text>
                    <Text style={styles.incidentTitle}>{incident?.title}</Text>
                    <View style={styles.incidentMeta}>
                        <Text style={styles.metaText}>📅 {fmtDate(incident?.createdAt)}</Text>
                        <Text style={[styles.metaText, { color: '#D97706' }]}>
                            ● Mức độ: {incident?.severity}
                        </Text>
                    </View>
                </View>

                {/* Danh sách phân công */}
                <Text style={styles.sectionTitle}>
                    Lịch sử phân công ({maintenances.length})
                </Text>

                {maintenances.length === 0 ? (
                    <View style={styles.empty}>
                        <Text style={{ fontSize: 36 }}>🔧</Text>
                        <Text style={styles.emptyText}>Chưa có phân công nào</Text>
                        <Text style={styles.emptyHint}>Nhấn "+ Phân công" để thêm</Text>
                    </View>
                ) : (
                    maintenances.map((m) => {
                        const cfg = STATUS_CFG[m.status];
                        return (
                            <View key={m.maintId} style={styles.maintCard}>
                                <View style={styles.maintHeader}>
                                    <View style={{ flex: 1 }}>
                                        <Text style={styles.maintStaff}>👷 {m.assignedToName}</Text>
                                        <Text style={styles.maintDate}>
                                            📅 {fmtDate(m.scheduledAt)}
                                        </Text>
                                    </View>
                                    <View style={[styles.statusBadge, { backgroundColor: cfg.bg }]}>
                                        <Text style={[styles.statusText, { color: cfg.color }]}>
                                            {cfg.label}
                                        </Text>
                                    </View>
                                </View>

                                <View style={styles.maintInfo}>
                                    <InfoItem label="Thời gian dự kiến" value={`${m.estimatedDuration} phút`} />
                                    <InfoItem label="Chi phí nhân công" value={`${m.laborCost.toLocaleString('vi-VN')}₫`} />
                                    <InfoItem label="Chi phí vật tư" value={`${m.materialCost.toLocaleString('vi-VN')}₫`} />
                                    <InfoItem label="Tổng chi phí" value={`${m.totalCost.toLocaleString('vi-VN')}₫`} bold />
                                </View>

                                {m.workReport ? (
                                    <View style={styles.reportBox}>
                                        <Text style={styles.reportLabel}>📋 Báo cáo:</Text>
                                        <Text style={styles.reportText}>{m.workReport}</Text>
                                    </View>
                                ) : null}

                                {/* Actions */}
                                {m.status === 'scheduled' && (
                                    <TouchableOpacity
                                        style={[styles.actionBtn, { backgroundColor: '#EFF6FF' }]}
                                        onPress={() => updateStatus(m, 'in_progress')}
                                    >
                                        <Text style={[styles.actionBtnText, { color: APP_COLORS.primary }]}>
                                            🔨 Bắt đầu sửa chữa
                                        </Text>
                                    </TouchableOpacity>
                                )}
                                {m.status === 'in_progress' && (
                                    <TouchableOpacity
                                        style={[styles.actionBtn, { backgroundColor: '#F0FDF4' }]}
                                        onPress={() => updateStatus(m, 'done')}
                                    >
                                        <Text style={[styles.actionBtnText, { color: '#16A34A' }]}>
                                            ✅ Đánh dấu hoàn thành
                                        </Text>
                                    </TouchableOpacity>
                                )}
                            </View>
                        );
                    })
                )}
                <View style={{ height: 40 }} />
            </ScrollView>

            {/* Modal phân công mới */}
            <Modal
                visible={showAssignForm}
                animationType="slide"
                transparent
                onRequestClose={() => setShowAssignForm(false)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalBox}>
                        <View style={styles.modalHeader}>
                            <Text style={styles.modalTitle}>🔧 Phân công bảo trì</Text>
                            <TouchableOpacity onPress={() => setShowAssignForm(false)}>
                                <Text style={styles.modalClose}>✕</Text>
                            </TouchableOpacity>
                        </View>

                        <ScrollView style={{ maxHeight: 520 }} contentContainerStyle={{ padding: 16 }}>
                            {/* Chọn nhân viên */}
                            <Text style={styles.formLabel}>Người phụ trách *</Text>
                            <TouchableOpacity
                                style={styles.staffSelectBtn}
                                onPress={() => setShowStaffPicker(true)}
                            >
                                <Text style={selectedStaff ? styles.staffSelected : styles.staffPlaceholder}>
                                    {selectedStaff ? `👷 ${selectedStaff.displayName}` : 'Nhấn để chọn nhân viên...'}
                                </Text>
                            </TouchableOpacity>

                            {/* Ngày dự kiến */}
                            <Text style={styles.formLabel}>Ngày dự kiến * (YYYY-MM-DD)</Text>
                            <TextInput
                                style={styles.formInput}
                                value={scheduledDate}
                                onChangeText={setScheduledDate}
                                placeholder="2026-04-25"
                                placeholderTextColor={APP_COLORS.textMuted}
                            />

                            {/* Giờ */}
                            <Text style={styles.formLabel}>Giờ bắt đầu</Text>
                            <TextInput
                                style={styles.formInput}
                                value={scheduledTime}
                                onChangeText={setScheduledTime}
                                placeholder="08:00"
                                placeholderTextColor={APP_COLORS.textMuted}
                            />

                            {/* Thời gian dự kiến */}
                            <Text style={styles.formLabel}>Thời gian dự kiến (phút)</Text>
                            <TextInput
                                style={styles.formInput}
                                value={estimatedDuration}
                                onChangeText={setEstimatedDuration}
                                keyboardType="numeric"
                                placeholder="60"
                                placeholderTextColor={APP_COLORS.textMuted}
                            />

                            {/* Chi phí */}
                            <View style={{ flexDirection: 'row', gap: 10 }}>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.formLabel}>Chi phí nhân công (₫)</Text>
                                    <TextInput
                                        style={styles.formInput}
                                        value={laborCost}
                                        onChangeText={setLaborCost}
                                        keyboardType="numeric"
                                        placeholder="0"
                                        placeholderTextColor={APP_COLORS.textMuted}
                                    />
                                </View>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.formLabel}>Chi phí vật tư (₫)</Text>
                                    <TextInput
                                        style={styles.formInput}
                                        value={materialCost}
                                        onChangeText={setMaterialCost}
                                        keyboardType="numeric"
                                        placeholder="0"
                                        placeholderTextColor={APP_COLORS.textMuted}
                                    />
                                </View>
                            </View>

                            {/* Tổng */}
                            {(laborCost || materialCost) && (
                                <View style={styles.totalBox}>
                                    <Text style={styles.totalLabel}>Tổng chi phí dự kiến:</Text>
                                    <Text style={styles.totalValue}>
                                        {((Number(laborCost) || 0) + (Number(materialCost) || 0)).toLocaleString('vi-VN')}₫
                                    </Text>
                                </View>
                            )}

                            <TouchableOpacity
                                style={[styles.saveBtn, isSaving && { opacity: 0.6 }]}
                                onPress={handleAssign}
                                disabled={isSaving}
                            >
                                {isSaving
                                    ? <ActivityIndicator color="#fff" />
                                    : <Text style={styles.saveBtnText}>✓ Xác nhận phân công</Text>
                                }
                            </TouchableOpacity>
                        </ScrollView>
                    </View>
                </View>
            </Modal>

            {/* Modal chọn nhân viên */}
            <Modal
                visible={showStaffPicker}
                animationType="slide"
                transparent
                onRequestClose={() => setShowStaffPicker(false)}
            >
                <View style={styles.modalOverlay}>
                    <View style={[styles.modalBox, { maxHeight: '60%' }]}>
                        <View style={styles.modalHeader}>
                            <Text style={styles.modalTitle}>👷 Chọn nhân viên</Text>
                            <TouchableOpacity onPress={() => setShowStaffPicker(false)}>
                                <Text style={styles.modalClose}>✕</Text>
                            </TouchableOpacity>
                        </View>
                        <FlatList
                            data={staffList}
                            keyExtractor={(s) => s.uid}
                            renderItem={({ item }) => (
                                <TouchableOpacity
                                    style={[styles.staffOption, selectedStaff?.uid === item.uid && styles.staffOptionSelected]}
                                    onPress={() => { setSelectedStaff(item); setShowStaffPicker(false); }}
                                >
                                    <View style={styles.staffAvatar}>
                                        <Text style={{ color: '#fff', fontFamily: FONTS.bold }}>
                                            {item.displayName?.[0]?.toUpperCase() ?? '?'}
                                        </Text>
                                    </View>
                                    <View style={{ flex: 1 }}>
                                        <Text style={styles.staffName}>{item.displayName}</Text>
                                        <Text style={styles.staffEmail}>{item.email}</Text>
                                    </View>
                                    {selectedStaff?.uid === item.uid && (
                                        <Text style={{ color: APP_COLORS.primary, fontSize: 18 }}>✓</Text>
                                    )}
                                </TouchableOpacity>
                            )}
                        />
                    </View>
                </View>
            </Modal>
        </View>
    );
}

function InfoItem({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
    return (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 }}>
            <Text style={{ fontSize: 12, color: APP_COLORS.textMuted }}>{label}</Text>
            <Text style={{ fontSize: 12, fontFamily: FONTS.bold ? '700' : '500', color: bold ? APP_COLORS.primary : APP_COLORS.text }}>
                {value}
            </Text>
        </View>
    );
}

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
    addBtn: { backgroundColor: APP_COLORS.primary, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 7 },
    addBtnText: { color: '#fff', fontFamily: FONTS.bold, fontSize: 13 },

    incidentCard: {
        backgroundColor: '#FFFFFF', margin: 16, borderRadius: 14,
        padding: 16, elevation: 2,
        borderLeftWidth: 4, borderLeftColor: APP_COLORS.primary,
    },
    incidentCode: { fontSize: 12, color: APP_COLORS.textMuted, fontFamily: FONTS.semiBold },
    incidentTitle: { fontSize: 16, fontFamily: FONTS.bold, color: APP_COLORS.text, marginVertical: 4 },
    incidentMeta: { flexDirection: 'row', gap: 16 },
    metaText: { fontSize: 12, color: APP_COLORS.textMuted },

    sectionTitle: { fontSize: 15, fontFamily: FONTS.bold, color: APP_COLORS.text, paddingHorizontal: 16, marginBottom: 8 },

    empty: { alignItems: 'center', paddingTop: 50, gap: 8 },
    emptyText: { fontSize: 16, fontFamily: FONTS.semiBold, color: APP_COLORS.text },
    emptyHint: { fontSize: 13, color: APP_COLORS.textMuted },

    maintCard: {
        backgroundColor: '#FFFFFF', marginHorizontal: 16, borderRadius: 14,
        padding: 14, marginBottom: 10, elevation: 2,
    },
    maintHeader: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 10 },
    maintStaff: { fontSize: 15, fontFamily: FONTS.bold, color: APP_COLORS.text },
    maintDate: { fontSize: 12, color: APP_COLORS.textMuted, marginTop: 2 },
    statusBadge: { borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 },
    statusText: { fontSize: 12, fontFamily: FONTS.semiBold },
    maintInfo: { backgroundColor: '#F9FAFB', borderRadius: 8, padding: 10, marginBottom: 8 },

    reportBox: { backgroundColor: '#FFFBEB', borderRadius: 8, padding: 10, marginBottom: 8 },
    reportLabel: { fontSize: 12, fontFamily: FONTS.bold, color: '#92400E', marginBottom: 4 },
    reportText: { fontSize: 13, color: APP_COLORS.text, lineHeight: 20 },

    actionBtn: { borderRadius: 10, paddingVertical: 10, alignItems: 'center', marginTop: 4 },
    actionBtnText: { fontSize: 14, fontFamily: FONTS.bold },

    // Modal
    modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
    modalBox: {
        backgroundColor: '#FFFFFF', borderTopLeftRadius: 20,
        borderTopRightRadius: 20, paddingBottom: 34,
    },
    modalHeader: {
        flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
        padding: 20, borderBottomWidth: 1, borderBottomColor: '#E5E7EB',
    },
    modalTitle: { fontSize: 17, fontFamily: FONTS.bold, color: APP_COLORS.text },
    modalClose: { fontSize: 20, color: APP_COLORS.textMuted, padding: 4 },

    formLabel: { fontSize: 13, fontFamily: FONTS.semiBold, color: APP_COLORS.text, marginBottom: 6, marginTop: 12 },
    formInput: {
        borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 9,
        paddingHorizontal: 12, paddingVertical: 11,
        fontSize: 14, color: APP_COLORS.text,
    },

    staffSelectBtn: {
        borderWidth: 1, borderColor: APP_COLORS.primary, borderRadius: 9,
        padding: 12, backgroundColor: '#EFF6FF',
    },
    staffSelected: { fontSize: 14, color: APP_COLORS.primary, fontFamily: FONTS.semiBold },
    staffPlaceholder: { fontSize: 14, color: APP_COLORS.textMuted },

    totalBox: {
        flexDirection: 'row', justifyContent: 'space-between',
        backgroundColor: '#F0FDF4', borderRadius: 8, padding: 12, marginTop: 8,
    },
    totalLabel: { fontSize: 13, color: APP_COLORS.textMuted },
    totalValue: { fontSize: 15, fontFamily: FONTS.bold, color: '#16A34A' },

    saveBtn: { backgroundColor: APP_COLORS.primary, borderRadius: 12, paddingVertical: 15, alignItems: 'center', marginTop: 16 },
    saveBtnText: { color: '#fff', fontSize: 16, fontFamily: FONTS.bold },

    staffOption: {
        flexDirection: 'row', alignItems: 'center', padding: 14, gap: 12,
        borderBottomWidth: 0.5, borderBottomColor: '#F3F4F6',
    },
    staffOptionSelected: { backgroundColor: '#EFF6FF' },
    staffAvatar: {
        width: 40, height: 40, borderRadius: 20,
        backgroundColor: APP_COLORS.primary,
        justifyContent: 'center', alignItems: 'center',
    },
    staffName: { fontSize: 14, fontFamily: FONTS.bold, color: APP_COLORS.text },
    staffEmail: { fontSize: 12, color: APP_COLORS.textMuted, marginTop: 2 },
});
