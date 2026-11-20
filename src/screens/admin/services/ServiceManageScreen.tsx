// src/screens/admin/services/ServiceManageScreen.tsx

import React, { useEffect, useState } from 'react';
import {
    View, Text, FlatList, TouchableOpacity, StyleSheet,
    Alert, Modal, TextInput, Switch, ActivityIndicator, ScrollView,
} from 'react-native';
import {
    subscribeServices, createService,
    updateService, deleteService,
} from '../../../services/service.service';
import { useAppSelector } from '../../../store';
import { Service } from '../../../types';
import { APP_COLORS, FONTS } from '../../../config/constants';

const SERVICE_TYPES = [
    { value: 'utility' as const, label: 'Theo chỉ số', icon: '📊', hint: 'Điện, nước...' },
    { value: 'fixed' as const, label: 'Phí cố định', icon: '📌', hint: 'Internet, rác...' },
    { value: 'usage' as const, label: 'Theo số lượt', icon: '🔢', hint: 'Giữ xe, giặt...' },
];

const PRESET_SERVICES = [
    { name: 'Tiền điện', type: 'utility' as const, unit: 'kWh', unitPrice: 3500, icon: '⚡' },
    { name: 'Tiền nước', type: 'utility' as const, unit: 'm³', unitPrice: 15000, icon: '💧' },
    { name: 'Internet', type: 'fixed' as const, unit: 'tháng', unitPrice: 100000, icon: '📡' },
    { name: 'Giữ xe máy', type: 'usage' as const, unit: 'xe/tháng', unitPrice: 100000, icon: '🛵' },
    { name: 'Giữ xe đạp', type: 'usage' as const, unit: 'xe/tháng', unitPrice: 50000, icon: '🚲' },
    { name: 'Thu rác', type: 'fixed' as const, unit: 'tháng', unitPrice: 20000, icon: '🗑️' },
];

interface ServiceForm {
    name: string; type: Service['type'];
    unit: string; unitPrice: string;
    description: string; icon: string;
    vatPercent: string; isActive: boolean; isDefault: boolean;
}

const DEFAULT_FORM: ServiceForm = {
    name: '', type: 'fixed', unit: 'tháng',
    unitPrice: '', description: '', icon: '⚙️',
    vatPercent: '0', isActive: true, isDefault: false,
};

const BUILDING_ID = 'building_default';

export default function ServiceManageScreen({ navigation }: any) {
    const { user } = useAppSelector((s) => s.auth);
    const [services, setServices] = useState<Service[]>([]);
    const [loading, setLoading] = useState(true);
    const [showModal, setShowModal] = useState(false);
    const [editTarget, setEditTarget] = useState<Service | null>(null);
    const [form, setForm] = useState<ServiceForm>(DEFAULT_FORM);
    const [saving, setSaving] = useState(false);
    const [pendingCount, setPendingCount] = useState(0);

    useEffect(() => {
        const unsub = subscribeServices(BUILDING_ID, (data) => {
            setServices(data); setLoading(false);
        });
        return () => unsub();
    }, []);

    // Đếm yêu cầu pending
    useEffect(() => {
        const { collection, query, where, onSnapshot } = require('firebase/firestore');
        const { db } = require('../../../config/firebase');
        const q = query(
            collection(db, 'service_requests'),
            where('status', '==', 'pending')
        );
        const unsub = onSnapshot(q, (snap: any) => setPendingCount(snap.size));
        return () => unsub();
    }, []);

    const openAdd = () => { setEditTarget(null); setForm(DEFAULT_FORM); setShowModal(true); };
    const openEdit = (svc: Service) => {
        setEditTarget(svc);
        setForm({
            name: svc.name, type: svc.type,
            unit: svc.unit, unitPrice: String(svc.unitPrice),
            description: svc.description, icon: svc.icon,
            vatPercent: String(svc.vatPercent ?? 0),
            isActive: svc.isActive, isDefault: svc.isDefault,
        });
        setShowModal(true);
    };

    const applyPreset = (preset: typeof PRESET_SERVICES[0]) => {
        setForm((f) => ({ ...f, name: preset.name, type: preset.type, unit: preset.unit, unitPrice: String(preset.unitPrice), icon: preset.icon }));
    };

    const handleSave = async () => {
        if (!form.name.trim()) { Alert.alert('Thiếu tên dịch vụ'); return; }
        if (!form.unit.trim()) { Alert.alert('Thiếu đơn vị'); return; }
        if (!form.unitPrice) { Alert.alert('Nhập đơn giá'); return; }
        setSaving(true);
        try {
            const payload = {
                name: form.name.trim(), type: form.type,
                unit: form.unit.trim(), unitPrice: Number(form.unitPrice),
                description: form.description, icon: form.icon || '⚙️',
                vatPercent: Number(form.vatPercent),
                isActive: form.isActive, isDefault: form.isDefault,
                buildingId: BUILDING_ID, createdBy: user!.uid,
            };
            if (editTarget) { await updateService(editTarget.serviceId, payload); Alert.alert('✅ Đã cập nhật dịch vụ'); }
            else { await createService(payload); Alert.alert('✅ Đã thêm dịch vụ mới'); }
            setShowModal(false);
        } catch (e: any) { Alert.alert('Lỗi', e.message); }
        finally { setSaving(false); }
    };

    const handleDelete = (svc: Service) => {
        Alert.alert('Xóa dịch vụ', `Xóa "${svc.name}"? Không thể hoàn tác.`, [
            { text: 'Hủy', style: 'cancel' },
            { text: 'Xóa', style: 'destructive', onPress: () => deleteService(svc.serviceId) },
        ]);
    };

    const toggle = (key: keyof ServiceForm, val: any) => setForm((f) => ({ ...f, [key]: val }));

    const TYPE_LABEL: Record<Service['type'], string> = {
        utility: 'Theo chỉ số', fixed: 'Cố định', usage: 'Theo lượt',
    };

    return (
        <View style={{ flex: 1, backgroundColor: '#F9FAFB' }}>
            {/* TopBar */}
            <View style={styles.topBar}>
                <TouchableOpacity onPress={() => navigation.goBack()}>
                    <Text style={styles.backBtn}>←</Text>
                </TouchableOpacity>
                <Text style={styles.pageTitle}>Quản lý dịch vụ</Text>
                <TouchableOpacity style={styles.addBtn} onPress={openAdd}>
                    <Text style={styles.addBtnText}>+ Thêm</Text>
                </TouchableOpacity>
            </View>

            {/* Nút xem yêu cầu từ tenant */}
            <TouchableOpacity
                style={styles.requestBanner}
                onPress={() => navigation.navigate('ServiceRequests')}
            >
                <Text style={styles.requestBannerIcon}>📋</Text>
                <Text style={styles.requestBannerText}>Yêu cầu dịch vụ từ người thuê</Text>
                {pendingCount > 0 && (
                    <View style={styles.requestBadge}>
                        <Text style={styles.requestBadgeText}>{pendingCount} chờ duyệt</Text>
                    </View>
                )}
                <Text style={styles.requestBannerArrow}>›</Text>
            </TouchableOpacity>

            {loading ? (
                <ActivityIndicator style={{ flex: 1 }} color={APP_COLORS.primary} />
            ) : (
                <FlatList
                    data={services}
                    keyExtractor={(s) => s.serviceId}
                    contentContainerStyle={styles.list}
                    ListEmptyComponent={
                        <View style={styles.emptyBox}>
                            <Text style={{ fontSize: 40 }}>⚙️</Text>
                            <Text style={styles.emptyText}>Chưa có dịch vụ nào</Text>
                            <Text style={styles.emptySub}>Nhấn "+ Thêm" để tạo dịch vụ đầu tiên</Text>
                        </View>
                    }
                    renderItem={({ item }) => (
                        <TouchableOpacity
                            style={styles.serviceCard}
                            onPress={() => openEdit(item)}
                            onLongPress={() => handleDelete(item)}
                        >
                            <Text style={styles.serviceIcon}>{item.icon}</Text>
                            <View style={{ flex: 1 }}>
                                <View style={styles.serviceRow}>
                                    <Text style={styles.serviceName}>{item.name}</Text>
                                    <View style={[styles.typeBadge, !item.isActive && styles.typeBadgeOff]}>
                                        <Text style={styles.typeBadgeText}>
                                            {item.isActive ? TYPE_LABEL[item.type] : 'Tắt'}
                                        </Text>
                                    </View>
                                </View>
                                <Text style={styles.servicePrice}>{item.unitPrice.toLocaleString('vi-VN')}₫ / {item.unit}</Text>
                                {item.description ? <Text style={styles.serviceDesc} numberOfLines={1}>{item.description}</Text> : null}
                                <View style={styles.tagRow}>
                                    {item.isDefault && <View style={styles.defaultTag}><Text style={styles.defaultTagText}>Mặc định</Text></View>}
                                    {item.vatPercent > 0 && <View style={styles.vatTag}><Text style={styles.vatTagText}>VAT {item.vatPercent}%</Text></View>}
                                </View>
                            </View>
                            <Text style={styles.chevron}>›</Text>
                        </TouchableOpacity>
                    )}
                />
            )}

            {/* Modal thêm/sửa */}
            <Modal visible={showModal} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setShowModal(false)}>
                <View style={styles.modalContainer}>
                    <View style={styles.modalHeader}>
                        <TouchableOpacity onPress={() => setShowModal(false)}><Text style={styles.modalCancel}>Hủy</Text></TouchableOpacity>
                        <Text style={styles.modalTitle}>{editTarget ? 'Sửa dịch vụ' : 'Thêm dịch vụ mới'}</Text>
                        <TouchableOpacity onPress={handleSave} disabled={saving}>
                            {saving ? <ActivityIndicator size="small" color={APP_COLORS.primary} /> : <Text style={styles.modalSave}>Lưu</Text>}
                        </TouchableOpacity>
                    </View>
                    <ScrollView contentContainerStyle={styles.modalContent} keyboardShouldPersistTaps="handled">
                        {!editTarget && (
                            <View style={styles.formSection}>
                                <Text style={styles.formSectionTitle}>Chọn nhanh</Text>
                                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                                    <View style={styles.presetRow}>
                                        {PRESET_SERVICES.map((p) => (
                                            <TouchableOpacity key={p.name} style={styles.presetChip} onPress={() => applyPreset(p)}>
                                                <Text>{p.icon}</Text>
                                                <Text style={styles.presetChipText}>{p.name}</Text>
                                            </TouchableOpacity>
                                        ))}
                                    </View>
                                </ScrollView>
                            </View>
                        )}
                        <View style={styles.formSection}>
                            <Text style={styles.formSectionTitle}>Thông tin</Text>
                            <Text style={styles.formLabel}>Tên dịch vụ *</Text>
                            <TextInput style={styles.formInput} value={form.name} onChangeText={(v) => toggle('name', v)} placeholder="VD: Tiền điện, Internet..." placeholderTextColor={APP_COLORS.textMuted} />
                            <Text style={styles.formLabel}>Icon (emoji)</Text>
                            <TextInput style={styles.formInput} value={form.icon} onChangeText={(v) => toggle('icon', v)} placeholder="⚙️" placeholderTextColor={APP_COLORS.textMuted} />
                            <Text style={styles.formLabel}>Mô tả</Text>
                            <TextInput style={[styles.formInput, { height: 72, textAlignVertical: 'top' }]} value={form.description} onChangeText={(v) => toggle('description', v)} placeholder="Ghi chú thêm..." placeholderTextColor={APP_COLORS.textMuted} multiline />
                        </View>
                        <View style={styles.formSection}>
                            <Text style={styles.formSectionTitle}>Loại tính phí</Text>
                            {SERVICE_TYPES.map((t) => (
                                <TouchableOpacity key={t.value} style={[styles.typeOption, form.type === t.value && styles.typeOptionActive]} onPress={() => toggle('type', t.value)}>
                                    <Text style={styles.typeOptionIcon}>{t.icon}</Text>
                                    <View style={{ flex: 1 }}>
                                        <Text style={[styles.typeOptionLabel, form.type === t.value && { color: APP_COLORS.primary }]}>{t.label}</Text>
                                        <Text style={styles.typeOptionHint}>{t.hint}</Text>
                                    </View>
                                    {form.type === t.value && <Text style={{ color: APP_COLORS.primary, fontSize: 18 }}>✓</Text>}
                                </TouchableOpacity>
                            ))}
                        </View>
                        <View style={styles.formSection}>
                            <Text style={styles.formSectionTitle}>Đơn giá</Text>
                            <View style={styles.twoCol}>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.formLabel}>Đơn vị *</Text>
                                    <TextInput style={styles.formInput} value={form.unit} onChangeText={(v) => toggle('unit', v)} placeholder="kWh, m³, tháng..." placeholderTextColor={APP_COLORS.textMuted} />
                                </View>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.formLabel}>Đơn giá (₫) *</Text>
                                    <TextInput style={styles.formInput} value={form.unitPrice} onChangeText={(v) => toggle('unitPrice', v)} keyboardType="numeric" placeholder="3500" placeholderTextColor={APP_COLORS.textMuted} />
                                </View>
                            </View>
                            <Text style={styles.formLabel}>VAT (%)</Text>
                            <TextInput style={styles.formInput} value={form.vatPercent} onChangeText={(v) => toggle('vatPercent', v)} keyboardType="numeric" placeholder="0" placeholderTextColor={APP_COLORS.textMuted} />
                            {form.unitPrice && form.unit ? (
                                <View style={styles.previewBox}>
                                    <Text style={styles.previewText}>
                                        {form.icon} {form.name || 'Dịch vụ'}: <Text style={styles.previewAmt}>{Number(form.unitPrice).toLocaleString('vi-VN')}₫/{form.unit}</Text>
                                        {Number(form.vatPercent) > 0 ? ` (+ VAT ${form.vatPercent}%)` : ''}
                                    </Text>
                                </View>
                            ) : null}
                        </View>
                        <View style={styles.formSection}>
                            <Text style={styles.formSectionTitle}>Cài đặt</Text>
                            <View style={styles.switchRow}>
                                <View><Text style={styles.switchLabel}>Kích hoạt</Text><Text style={styles.switchHint}>Tắt để ẩn khỏi danh sách</Text></View>
                                <Switch value={form.isActive} onValueChange={(v) => toggle('isActive', v)} trackColor={{ true: APP_COLORS.primary }} />
                            </View>
                            <View style={styles.switchRow}>
                                <View><Text style={styles.switchLabel}>Dịch vụ mặc định</Text><Text style={styles.switchHint}>Tự động áp dụng cho phòng mới</Text></View>
                                <Switch value={form.isDefault} onValueChange={(v) => toggle('isDefault', v)} trackColor={{ true: APP_COLORS.primary }} />
                            </View>
                        </View>
                    </ScrollView>
                </View>
            </Modal>
        </View>
    );
}

const styles = StyleSheet.create({
    topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#fff', paddingHorizontal: 16, paddingTop: 56, paddingBottom: 14, borderBottomWidth: 1, borderBottomColor: '#E5E7EB' },
    backBtn: { fontSize: 22, color: APP_COLORS.primary, width: 40 },
    pageTitle: { fontSize: 18, fontFamily: FONTS.bold, color: APP_COLORS.text },
    addBtn: { backgroundColor: APP_COLORS.primary, borderRadius: 8, paddingHorizontal: 14, paddingVertical: 8 },
    addBtnText: { color: '#fff', fontFamily: FONTS.semiBold, fontSize: 14 },

    // Banner yêu cầu
    requestBanner: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFBEB', paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#FDE68A', gap: 8 },
    requestBannerIcon: { fontSize: 18 },
    requestBannerText: { flex: 1, fontSize: 14, fontFamily: FONTS.semiBold, color: '#92400E' },
    requestBadge: { backgroundColor: '#D97706', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 3 },
    requestBadgeText: { fontSize: 11, color: '#FFFFFF', fontFamily: FONTS.bold },
    requestBannerArrow: { fontSize: 20, color: '#D97706' },

    list: { padding: 16, paddingBottom: 32 },
    emptyBox: { alignItems: 'center', marginTop: 60, gap: 8 },
    emptyText: { fontSize: 17, fontFamily: FONTS.semiBold, color: APP_COLORS.text },
    emptySub: { fontSize: 13, color: APP_COLORS.textMuted, textAlign: 'center' },
    serviceCard: { backgroundColor: '#fff', borderRadius: 14, padding: 14, marginBottom: 10, flexDirection: 'row', alignItems: 'center', gap: 12, elevation: 2 },
    serviceIcon: { fontSize: 30, width: 42, textAlign: 'center' },
    serviceRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 2 },
    serviceName: { fontSize: 15, fontFamily: FONTS.bold, color: APP_COLORS.text, flex: 1 },
    servicePrice: { fontSize: 13, color: APP_COLORS.primary, fontFamily: FONTS.semiBold, marginBottom: 2 },
    serviceDesc: { fontSize: 12, color: APP_COLORS.textMuted },
    typeBadge: { backgroundColor: '#EFF6FF', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
    typeBadgeOff: { backgroundColor: '#F3F4F6' },
    typeBadgeText: { fontSize: 11, color: APP_COLORS.primary, fontFamily: FONTS.semiBold },
    tagRow: { flexDirection: 'row', gap: 6, marginTop: 4 },
    defaultTag: { backgroundColor: '#FEF3C7', borderRadius: 4, paddingHorizontal: 6, paddingVertical: 2 },
    defaultTagText: { fontSize: 10, color: '#92400E', fontFamily: FONTS.semiBold },
    vatTag: { backgroundColor: '#F0FDF4', borderRadius: 4, paddingHorizontal: 6, paddingVertical: 2 },
    vatTagText: { fontSize: 10, color: '#16A34A', fontFamily: FONTS.semiBold },
    chevron: { fontSize: 22, color: APP_COLORS.textMuted },
    modalContainer: { flex: 1, backgroundColor: '#F9FAFB' },
    modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#fff', paddingHorizontal: 16, paddingTop: 56, paddingBottom: 14, borderBottomWidth: 1, borderBottomColor: '#E5E7EB' },
    modalCancel: { fontSize: 15, color: APP_COLORS.textMuted },
    modalTitle: { fontSize: 17, fontFamily: FONTS.bold, color: APP_COLORS.text },
    modalSave: { fontSize: 15, color: APP_COLORS.primary, fontFamily: FONTS.bold },
    modalContent: { padding: 16, paddingBottom: 40 },
    formSection: { backgroundColor: '#fff', borderRadius: 14, padding: 16, marginBottom: 14, elevation: 2 },
    formSectionTitle: { fontSize: 14, fontFamily: FONTS.bold, color: APP_COLORS.text, marginBottom: 14, paddingLeft: 10, borderLeftWidth: 3, borderLeftColor: APP_COLORS.primary },
    formLabel: { fontSize: 13, fontFamily: FONTS.semiBold, color: APP_COLORS.text, marginBottom: 6 },
    formInput: { borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 9, paddingHorizontal: 12, paddingVertical: 11, fontSize: 14, color: APP_COLORS.text, marginBottom: 14 },
    twoCol: { flexDirection: 'row', gap: 12 },
    typeOption: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 10, marginBottom: 8, borderWidth: 1, borderColor: '#E5E7EB', backgroundColor: '#F9FAFB' },
    typeOptionActive: { borderColor: APP_COLORS.primary, backgroundColor: '#EFF6FF' },
    typeOptionIcon: { fontSize: 20, width: 28, textAlign: 'center' },
    typeOptionLabel: { fontSize: 14, fontFamily: FONTS.semiBold, color: APP_COLORS.text },
    typeOptionHint: { fontSize: 12, color: APP_COLORS.textMuted, marginTop: 1 },
    presetRow: { flexDirection: 'row', gap: 8, paddingBottom: 4 },
    presetChip: { backgroundColor: '#EFF6FF', borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8, borderWidth: 1, borderColor: '#BFDBFE', flexDirection: 'row', alignItems: 'center', gap: 6 },
    presetChipText: { fontSize: 13, color: APP_COLORS.primary, fontFamily: FONTS.medium },
    previewBox: { backgroundColor: '#F0FDF4', borderRadius: 8, padding: 12, borderWidth: 1, borderColor: '#BBF7D0' },
    previewText: { fontSize: 13, color: '#166534' },
    previewAmt: { fontFamily: FONTS.bold },
    switchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 0.5, borderColor: '#F3F4F6' },
    switchLabel: { fontSize: 14, fontFamily: FONTS.semiBold, color: APP_COLORS.text },
    switchHint: { fontSize: 12, color: APP_COLORS.textMuted, marginTop: 2 },
});
