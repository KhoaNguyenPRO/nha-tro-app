// src/screens/admin/rooms/RoomAmenityScreen.tsx
// Quản lý tiện nghi của 1 phòng

import React, { useEffect, useState } from 'react';
import {
    View, Text, FlatList, TouchableOpacity, StyleSheet,
    Modal, TextInput, ScrollView, Alert, ActivityIndicator,
    Switch,
} from 'react-native';
import {
    collection, query, where, onSnapshot,
    addDoc, updateDoc, deleteDoc, doc, serverTimestamp, Timestamp,
} from 'firebase/firestore';

import { db } from '../../../config/firebase';
import { APP_COLORS, FONTS } from '../../../config/constants';

// ── Types ─────────────────────────────────────────────────
interface RoomAmenity {
    amenityId: string;
    roomId: string;
    buildingId: string;
    name: string;
    icon: string;
    brand: string;
    model: string;
    serialNumber: string;
    condition: 'new' | 'good' | 'fair' | 'poor';
    quantity: number;
    purchaseDate: any;
    warrantyExpiry: any;
    note: string;
    createdAt: any;
    updatedAt: any;
}

const CONDITION_CFG = {
    new: { label: 'Mới', color: '#16A34A', bg: '#F0FDF4' },
    good: { label: 'Tốt', color: '#2563EB', bg: '#EFF6FF' },
    fair: { label: 'Bình thường', color: '#D97706', bg: '#FFFBEB' },
    poor: { label: 'Cần thay', color: '#DC2626', bg: '#FEF2F2' },
};

// Tiện nghi gợi ý nhanh
const QUICK_AMENITIES = [
    { name: 'Điều hòa', icon: '❄️' },
    { name: 'Nóng lạnh', icon: '🚿' },
    { name: 'Tủ lạnh', icon: '🧊' },
    { name: 'Máy giặt', icon: '🫧' },
    { name: 'TV', icon: '📺' },
    { name: 'Giường', icon: '🛏️' },
    { name: 'Tủ quần áo', icon: '🗄️' },
    { name: 'Bàn làm việc', icon: '🪑' },
    { name: 'Bình nóng lạnh', icon: '♨️' },
    { name: 'Khóa cửa điện', icon: '🔐' },
    { name: 'Camera', icon: '📷' },
    { name: 'Wifi', icon: '📶' },
];

// ✅ Fix — khai báo type rõ ràng
const EMPTY_FORM: {
    name: string; icon: string; brand: string; model: string;
    serialNumber: string; condition: 'new' | 'good' | 'fair' | 'poor';
    quantity: string; purchaseDate: string; warrantyExpiry: string; note: string;
} = {
    name: '', icon: '🪑', brand: '', model: '',
    serialNumber: '', condition: 'good',
    quantity: '1', purchaseDate: '', warrantyExpiry: '', note: '',
};

export default function RoomAmenityScreen({ navigation, route }: any) {
    const { roomId, roomNumber, buildingId } = route.params;

    const [amenities, setAmenities] = useState<RoomAmenity[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [showForm, setShowForm] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [editTarget, setEditTarget] = useState<RoomAmenity | null>(null);
    const [form, setForm] = useState({ ...EMPTY_FORM });
    const [showQuick, setShowQuick] = useState(true);

    useEffect(() => {
        const q = query(
            collection(db, 'room_amenities'),
            where('roomId', '==', roomId)
        );
        const unsub = onSnapshot(q, (snap) => {
            const data = snap.docs
                .map((d) => ({ amenityId: d.id, ...d.data() } as RoomAmenity))
                .sort((a, b) => (a.name ?? '').localeCompare(b.name ?? '', 'vi'));
            setAmenities(data);
            setIsLoading(false);
        }, (err) => { console.error(err); setIsLoading(false); });
        return () => unsub();
    }, [roomId]);

    const openAdd = (preset?: { name: string; icon: string }) => {
        setEditTarget(null);
        setForm({ ...EMPTY_FORM, ...(preset ?? {}) });
        setShowForm(true);
    };

    const openEdit = (a: RoomAmenity) => {
        setEditTarget(a);
        setForm({
            name: a.name,
            icon: a.icon,
            brand: a.brand,
            model: a.model,
            serialNumber: a.serialNumber,
            condition: a.condition,
            quantity: String(a.quantity),
            purchaseDate: a.purchaseDate?.toDate ? a.purchaseDate.toDate().toISOString().slice(0, 10) : '',
            warrantyExpiry: a.warrantyExpiry?.toDate ? a.warrantyExpiry.toDate().toISOString().slice(0, 10) : '',
            note: a.note,
        });
        setShowForm(true);
    };

    const handleSave = async () => {
        if (!form.name.trim()) { Alert.alert('Thiếu thông tin', 'Nhập tên tiện nghi.'); return; }

        const toTs = (s: string) => {
            if (!s) return null;
            try { return Timestamp.fromDate(new Date(s)); } catch { return null; }
        };

        const payload = {
            roomId,
            buildingId: buildingId ?? 'building_default',
            name: form.name.trim(),
            icon: form.icon || '🪑',
            brand: form.brand.trim(),
            model: form.model.trim(),
            serialNumber: form.serialNumber.trim(),
            condition: form.condition,
            quantity: Number(form.quantity) || 1,
            purchaseDate: toTs(form.purchaseDate),
            warrantyExpiry: toTs(form.warrantyExpiry),
            note: form.note.trim(),
            updatedAt: serverTimestamp(),
        };

        setIsSaving(true);
        try {
            if (editTarget) {
                await updateDoc(doc(db, 'room_amenities', editTarget.amenityId), payload);
            } else {
                await addDoc(collection(db, 'room_amenities'), {
                    ...payload, createdAt: serverTimestamp(),
                });
            }
            setShowForm(false);
        } catch (e: any) {
            Alert.alert('❌ Lỗi', e.message);
        } finally {
            setIsSaving(false);
        }
    };

    const handleDelete = (a: RoomAmenity) => {
        Alert.alert('Xóa tiện nghi', `Xóa "${a.name}" khỏi phòng?`, [
            { text: 'Hủy', style: 'cancel' },
            {
                text: 'Xóa', style: 'destructive',
                onPress: () => deleteDoc(doc(db, 'room_amenities', a.amenityId))
            },
        ]);
    };

    const fmtDate = (ts: any) => {
        try { return ts?.toDate?.().toLocaleDateString('vi-VN') ?? '---'; }
        catch { return '---'; }
    };

    const setF = (key: string, val: string) => setForm((f) => ({ ...f, [key]: val }));

    // Thống kê
    const stats = {
        total: amenities.length,
        new: amenities.filter((a) => a.condition === 'new').length,
        good: amenities.filter((a) => a.condition === 'good').length,
        poor: amenities.filter((a) => a.condition === 'poor').length,
    };

    if (isLoading) return <View style={styles.loadCenter}><ActivityIndicator size="large" color={APP_COLORS.primary} /></View>;

    return (
        <View style={{ flex: 1, backgroundColor: '#F9FAFB' }}>
            {/* Header */}
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()}>
                    <Text style={styles.backBtn}>←</Text>
                </TouchableOpacity>
                <View style={{ flex: 1 }}>
                    <Text style={styles.headerTitle}>Tiện nghi phòng</Text>
                    <Text style={styles.headerSub}>Phòng {roomNumber}</Text>
                </View>
                <TouchableOpacity style={styles.addBtn} onPress={() => openAdd()}>
                    <Text style={styles.addBtnText}>+ Thêm</Text>
                </TouchableOpacity>
            </View>

            <FlatList
                data={amenities}
                keyExtractor={(a) => a.amenityId}
                contentContainerStyle={styles.list}
                showsVerticalScrollIndicator={false}
                ListHeaderComponent={
                    <View>
                        {/* Thống kê */}
                        <View style={styles.statsRow}>
                            <StatBox label="Tổng" value={stats.total} color="#6B7280" bg="#F3F4F6" />
                            <StatBox label="Mới" value={stats.new} color="#16A34A" bg="#F0FDF4" />
                            <StatBox label="Tốt" value={stats.good} color="#2563EB" bg="#EFF6FF" />
                            <StatBox label="Cần thay" value={stats.poor} color="#DC2626" bg="#FEF2F2" />
                        </View>

                        {/* Quick add */}
                        <TouchableOpacity
                            style={styles.quickToggle}
                            onPress={() => setShowQuick(!showQuick)}
                        >
                            <Text style={styles.quickToggleText}>
                                ⚡ Thêm nhanh {showQuick ? '▲' : '▼'}
                            </Text>
                        </TouchableOpacity>

                        {showQuick && (
                            <View style={styles.quickGrid}>
                                {QUICK_AMENITIES.map((q) => (
                                    <TouchableOpacity
                                        key={q.name}
                                        style={[
                                            styles.quickChip,
                                            amenities.some((a) => a.name === q.name) && styles.quickChipAdded,
                                        ]}
                                        onPress={() => openAdd(q)}
                                    >
                                        <Text style={{ fontSize: 18 }}>{q.icon}</Text>
                                        <Text style={styles.quickChipText}>{q.name}</Text>
                                        {amenities.some((a) => a.name === q.name) && (
                                            <Text style={styles.quickChipBadge}>✓</Text>
                                        )}
                                    </TouchableOpacity>
                                ))}
                            </View>
                        )}

                        <Text style={styles.sectionLabel}>
                            Danh sách tiện nghi ({amenities.length})
                        </Text>
                    </View>
                }
                ListEmptyComponent={
                    <View style={styles.empty}>
                        <Text style={{ fontSize: 40 }}>🛋️</Text>
                        <Text style={styles.emptyTitle}>Chưa có tiện nghi nào</Text>
                        <Text style={styles.emptyHint}>Nhấn "Thêm nhanh" hoặc "+ Thêm" để bắt đầu</Text>
                    </View>
                }
                renderItem={({ item }) => {
                    const cond = CONDITION_CFG[item.condition];
                    return (
                        <View style={styles.card}>
                            <View style={styles.cardHeader}>
                                <Text style={styles.cardIcon}>{item.icon || '🪑'}</Text>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.cardName}>{item.name}</Text>
                                    {item.brand ? (
                                        <Text style={styles.cardBrand}>{item.brand} {item.model}</Text>
                                    ) : null}
                                </View>
                                <View style={[styles.condBadge, { backgroundColor: cond.bg }]}>
                                    <Text style={[styles.condText, { color: cond.color }]}>{cond.label}</Text>
                                </View>
                            </View>

                            <View style={styles.cardDetails}>
                                <Detail label="Số lượng" value={`${item.quantity} cái`} />
                                {item.serialNumber ? <Detail label="Serial" value={item.serialNumber} /> : null}
                                {item.purchaseDate ? <Detail label="Ngày mua" value={fmtDate(item.purchaseDate)} /> : null}
                                {item.warrantyExpiry ? <Detail label="Bảo hành đến" value={fmtDate(item.warrantyExpiry)} /> : null}
                            </View>

                            {item.note ? (
                                <Text style={styles.cardNote}>📝 {item.note}</Text>
                            ) : null}

                            <View style={styles.cardActions}>
                                <TouchableOpacity
                                    style={styles.editBtn}
                                    onPress={() => openEdit(item)}
                                >
                                    <Text style={styles.editBtnText}>✏️ Sửa</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={styles.deleteBtn}
                                    onPress={() => handleDelete(item)}
                                >
                                    <Text style={styles.deleteBtnText}>🗑️ Xóa</Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                    );
                }}
            />

            {/* Modal thêm/sửa */}
            <Modal
                visible={showForm}
                animationType="slide"
                transparent
                onRequestClose={() => setShowForm(false)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalBox}>
                        <View style={styles.modalHeader}>
                            <Text style={styles.modalTitle}>
                                {editTarget ? '✏️ Sửa tiện nghi' : '➕ Thêm tiện nghi'}
                            </Text>
                            <TouchableOpacity onPress={() => setShowForm(false)}>
                                <Text style={styles.modalClose}>✕</Text>
                            </TouchableOpacity>
                        </View>

                        <ScrollView contentContainerStyle={styles.formContent} keyboardShouldPersistTaps="handled">

                            {/* Icon + Tên */}
                            <Text style={styles.formLabel}>Icon</Text>
                            <TextInput style={styles.formInput} value={form.icon} onChangeText={(v) => setF('icon', v)} placeholder="🪑" />

                            <Text style={styles.formLabel}>Tên tiện nghi *</Text>
                            <TextInput style={styles.formInput} value={form.name} onChangeText={(v) => setF('name', v)} placeholder="VD: Điều hòa" />

                            {/* Thương hiệu */}
                            <View style={{ flexDirection: 'row', gap: 10 }}>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.formLabel}>Nhãn hiệu</Text>
                                    <TextInput style={styles.formInput} value={form.brand} onChangeText={(v) => setF('brand', v)} placeholder="Daikin" />
                                </View>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.formLabel}>Model</Text>
                                    <TextInput style={styles.formInput} value={form.model} onChangeText={(v) => setF('model', v)} placeholder="FTF25UV2S" />
                                </View>
                            </View>

                            <Text style={styles.formLabel}>Số serial</Text>
                            <TextInput style={styles.formInput} value={form.serialNumber} onChangeText={(v) => setF('serialNumber', v)} placeholder="SN123456" />

                            {/* Số lượng */}
                            <Text style={styles.formLabel}>Số lượng</Text>
                            <TextInput style={styles.formInput} value={form.quantity} onChangeText={(v) => setF('quantity', v)} keyboardType="numeric" placeholder="1" />

                            {/* Tình trạng */}
                            <Text style={styles.formLabel}>Tình trạng</Text>
                            <View style={styles.condRow}>
                                {(Object.entries(CONDITION_CFG) as [string, any][]).map(([key, cfg]) => (
                                    <TouchableOpacity
                                        key={key}
                                        style={[styles.condChip, form.condition === key && { backgroundColor: cfg.bg, borderColor: cfg.color }]}
                                        onPress={() => setF('condition', key)}
                                    >
                                        <Text style={[styles.condChipText, form.condition === key && { color: cfg.color, fontFamily: FONTS.bold }]}>
                                            {cfg.label}
                                        </Text>
                                    </TouchableOpacity>
                                ))}
                            </View>

                            {/* Ngày mua / Bảo hành */}
                            <View style={{ flexDirection: 'row', gap: 10 }}>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.formLabel}>Ngày mua (YYYY-MM-DD)</Text>
                                    <TextInput style={styles.formInput} value={form.purchaseDate} onChangeText={(v) => setF('purchaseDate', v)} placeholder="2024-01-15" />
                                </View>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.formLabel}>Bảo hành đến</Text>
                                    <TextInput style={styles.formInput} value={form.warrantyExpiry} onChangeText={(v) => setF('warrantyExpiry', v)} placeholder="2026-01-15" />
                                </View>
                            </View>

                            {/* Ghi chú */}
                            <Text style={styles.formLabel}>Ghi chú</Text>
                            <TextInput
                                style={[styles.formInput, { height: 72, textAlignVertical: 'top' }]}
                                value={form.note}
                                onChangeText={(v) => setF('note', v)}
                                placeholder="Ghi chú thêm..."
                                multiline
                            />

                            <TouchableOpacity
                                style={[styles.saveBtn, isSaving && { opacity: 0.6 }]}
                                onPress={handleSave}
                                disabled={isSaving}
                            >
                                {isSaving
                                    ? <ActivityIndicator color="#fff" />
                                    : <Text style={styles.saveBtnText}>
                                        {editTarget ? '💾 Cập nhật' : '✓ Thêm tiện nghi'}
                                    </Text>
                                }
                            </TouchableOpacity>
                        </ScrollView>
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
    box: { flex: 1, alignItems: 'center', borderRadius: 10, paddingVertical: 10 },
    val: { fontSize: 20, fontFamily: FONTS.bold },
    lbl: { fontSize: 10, color: APP_COLORS.textMuted, marginTop: 2, textAlign: 'center' },
});

function Detail({ label, value }: { label: string; value: string }) {
    return (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3 }}>
            <Text style={{ fontSize: 12, color: APP_COLORS.textMuted }}>{label}</Text>
            <Text style={{ fontSize: 12, fontFamily: FONTS.semiBold, color: APP_COLORS.text }}>{value}</Text>
        </View>
    );
}

const styles = StyleSheet.create({
    loadCenter: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    header: {
        flexDirection: 'row', alignItems: 'center', gap: 10,
        backgroundColor: '#FFFFFF', paddingHorizontal: 16,
        paddingTop: 56, paddingBottom: 14,
        borderBottomWidth: 1, borderBottomColor: '#E5E7EB',
    },
    backBtn: { fontSize: 22, color: APP_COLORS.primary, width: 36 },
    headerTitle: { fontSize: 17, fontFamily: FONTS.bold, color: APP_COLORS.text },
    headerSub: { fontSize: 12, color: APP_COLORS.textMuted, marginTop: 1 },
    addBtn: { backgroundColor: APP_COLORS.primary, borderRadius: 8, paddingHorizontal: 14, paddingVertical: 7 },
    addBtnText: { color: '#fff', fontFamily: FONTS.bold, fontSize: 13 },

    list: { padding: 16, paddingBottom: 40 },
    statsRow: { flexDirection: 'row', gap: 8, marginBottom: 14 },
    sectionLabel: { fontSize: 13, fontFamily: FONTS.bold, color: APP_COLORS.textMuted, marginBottom: 8, textTransform: 'uppercase' },

    quickToggle: { backgroundColor: '#FFFFFF', borderRadius: 10, padding: 12, marginBottom: 10, elevation: 1 },
    quickToggleText: { fontSize: 14, fontFamily: FONTS.bold, color: APP_COLORS.primary },
    quickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 },
    quickChip: {
        flexDirection: 'row', alignItems: 'center', gap: 4,
        backgroundColor: '#FFFFFF', borderRadius: 20, paddingHorizontal: 12, paddingVertical: 7,
        borderWidth: 1, borderColor: '#E5E7EB', elevation: 1,
    },
    quickChipAdded: { borderColor: APP_COLORS.primary, backgroundColor: '#EFF6FF' },
    quickChipText: { fontSize: 12, color: APP_COLORS.text, fontFamily: FONTS.medium },
    quickChipBadge: { fontSize: 12, color: APP_COLORS.primary, fontFamily: FONTS.bold },

    empty: { alignItems: 'center', paddingTop: 40, gap: 8 },
    emptyTitle: { fontSize: 16, fontFamily: FONTS.bold, color: APP_COLORS.text },
    emptyHint: { fontSize: 13, color: APP_COLORS.textMuted, textAlign: 'center' },

    card: { backgroundColor: '#FFFFFF', borderRadius: 14, padding: 14, marginBottom: 10, elevation: 2 },
    cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
    cardIcon: { fontSize: 28 },
    cardName: { fontSize: 15, fontFamily: FONTS.bold, color: APP_COLORS.text },
    cardBrand: { fontSize: 12, color: APP_COLORS.textMuted, marginTop: 2 },
    condBadge: { borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 },
    condText: { fontSize: 11, fontFamily: FONTS.bold },
    cardDetails: { backgroundColor: '#F9FAFB', borderRadius: 8, padding: 10, marginBottom: 8 },
    cardNote: { fontSize: 12, color: APP_COLORS.textMuted, marginBottom: 8, fontStyle: 'italic' },
    cardActions: { flexDirection: 'row', gap: 8 },
    editBtn: { flex: 1, backgroundColor: '#EFF6FF', borderRadius: 8, paddingVertical: 8, alignItems: 'center' },
    editBtnText: { fontSize: 13, color: APP_COLORS.primary, fontFamily: FONTS.bold },
    deleteBtn: { flex: 1, backgroundColor: '#FEF2F2', borderRadius: 8, paddingVertical: 8, alignItems: 'center' },
    deleteBtnText: { fontSize: 13, color: '#DC2626', fontFamily: FONTS.bold },

    modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
    modalBox: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingBottom: 34, maxHeight: '90%' },
    modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20, borderBottomWidth: 1, borderBottomColor: '#E5E7EB' },
    modalTitle: { fontSize: 17, fontFamily: FONTS.bold, color: APP_COLORS.text },
    modalClose: { fontSize: 20, color: APP_COLORS.textMuted, padding: 4 },
    formContent: { padding: 16, paddingBottom: 8 },
    formLabel: { fontSize: 13, fontFamily: FONTS.semiBold, color: APP_COLORS.text, marginBottom: 6, marginTop: 10 },
    formInput: { borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 9, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, color: APP_COLORS.text, backgroundColor: '#FAFAFA' },

    condRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginBottom: 4 },
    condChip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, borderWidth: 1, borderColor: '#E5E7EB', backgroundColor: '#FFFFFF' },
    condChipText: { fontSize: 13, color: APP_COLORS.textMuted },

    saveBtn: { backgroundColor: APP_COLORS.primary, borderRadius: 12, paddingVertical: 14, alignItems: 'center', marginTop: 16 },
    saveBtnText: { color: '#fff', fontSize: 16, fontFamily: FONTS.bold },
});
