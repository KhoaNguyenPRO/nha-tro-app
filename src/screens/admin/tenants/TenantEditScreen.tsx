// src/screens/admin/tenants/TenantEditScreen.tsx
// Form chỉnh sửa thông tin người thuê

import React, { useState } from 'react';
import {
    View, Text, TextInput, TouchableOpacity, StyleSheet,
    ScrollView, Alert, ActivityIndicator,
} from 'react-native';
import {
    doc, updateDoc, addDoc, collection, serverTimestamp,
    getDocs, query, where,
} from 'firebase/firestore';

import { db } from '../../../config/firebase';
import { COLLECTIONS, APP_COLORS, FONTS } from '../../../config/constants';

interface Props {
    navigation: any;
    route: any;
}

export default function TenantEditScreen({ navigation, route }: Props) {
    const { tenant, tenantDocId } = route.params;
    // tenant: TenantData object
    // tenantDocId: document ID trong collection tenants ('' nếu chưa có)

    const [isSaving, setIsSaving] = useState(false);

    const [form, setForm] = useState({
        fullName: tenant.fullName ?? '',
        cccdNumber: tenant.cccdNumber ?? '',
        cccdIssuedPlace: tenant.cccdIssuedPlace ?? '',
        permanentAddress: tenant.permanentAddress ?? '',
        temporaryAddress: tenant.temporaryAddress ?? '',
        occupation: tenant.occupation ?? '',
        workplace: tenant.workplace ?? '',
        vehicleType: tenant.vehicleType ?? '',
        vehiclePlate: tenant.vehiclePlate ?? '',
        emergencyContact: tenant.emergencyContact ?? '',
        emergencyPhone: tenant.emergencyPhone ?? '',
        note: tenant.note ?? '',
    });

    const set = (key: keyof typeof form) => (val: string) =>
        setForm((prev) => ({ ...prev, [key]: val }));

    const handleSave = async () => {
        if (!form.fullName.trim()) {
            Alert.alert('Thiếu thông tin', 'Vui lòng nhập họ tên người thuê.');
            return;
        }
        setIsSaving(true);
        try {
            const now = serverTimestamp();
            const payload = {
                fullName: form.fullName.trim(),
                cccdNumber: form.cccdNumber.trim(),
                cccdIssuedPlace: form.cccdIssuedPlace.trim(),
                permanentAddress: form.permanentAddress.trim(),
                temporaryAddress: form.temporaryAddress.trim(),
                occupation: form.occupation.trim(),
                workplace: form.workplace.trim(),
                vehicleType: form.vehicleType.trim(),
                vehiclePlate: form.vehiclePlate.trim(),
                emergencyContact: form.emergencyContact.trim(),
                emergencyPhone: form.emergencyPhone.trim(),
                note: form.note.trim(),
                updatedAt: now,
            };

            if (tenantDocId) {
                // Cập nhật document đã có
                await updateDoc(doc(db, COLLECTIONS.TENANTS, tenantDocId), payload);
            } else {
                // Tạo mới document trong tenants
                await addDoc(collection(db, COLLECTIONS.TENANTS), {
                    userId: tenant.userId,
                    roomId: tenant.roomId ?? '',
                    buildingId: tenant.buildingId ?? 'building_default',
                    cccdFrontUrl: '',
                    cccdBackUrl: '',
                    cccdIssuedDate: null,
                    moveInDate: null,
                    moveOutDate: null,
                    status: tenant.status ?? 'active',
                    createdAt: now,
                    ...payload,
                });
            }

            Alert.alert('✅ Đã lưu', 'Thông tin người thuê đã được cập nhật.', [
                { text: 'OK', onPress: () => navigation.goBack() },
            ]);
        } catch (e: any) {
            Alert.alert('❌ Lỗi', e.message);
        } finally {
            setIsSaving(false);
        }
    };

    const Field = ({
        label, value, onChange, placeholder, keyboard, multiline,
    }: {
        label: string; value: string;
        onChange: (v: string) => void;
        placeholder?: string; keyboard?: any; multiline?: boolean;
    }) => (
        <View style={styles.fieldGroup}>
            <Text style={styles.label}>{label}</Text>
            <TextInput
                style={[styles.input, multiline && styles.textarea]}
                value={value}
                onChangeText={onChange}
                placeholder={placeholder ?? label}
                placeholderTextColor={APP_COLORS.textMuted}
                keyboardType={keyboard ?? 'default'}
                multiline={multiline}
                numberOfLines={multiline ? 3 : 1}
                textAlignVertical={multiline ? 'top' : 'center'}
            />
        </View>
    );

    return (
        <View style={{ flex: 1, backgroundColor: '#F9FAFB' }}>
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()}>
                    <Text style={styles.backBtn}>← Quay lại</Text>
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Chỉnh sửa người thuê</Text>
                <View style={{ width: 70 }} />
            </View>

            <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">

                {/* Thông tin cá nhân */}
                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>👤 Thông tin cá nhân</Text>
                    <Field label="Họ và tên *" value={form.fullName} onChange={set('fullName')} placeholder="Nguyễn Văn A" />
                    <Field label="Số CCCD / CMND" value={form.cccdNumber} onChange={set('cccdNumber')} placeholder="079201XXXXXX" keyboard="numeric" />
                    <Field label="Nơi cấp CCCD" value={form.cccdIssuedPlace} onChange={set('cccdIssuedPlace')} placeholder="Cục Cảnh sát ĐKQL CƯ TT..." />
                    <Field label="Nghề nghiệp" value={form.occupation} onChange={set('occupation')} placeholder="Sinh viên / Nhân viên văn phòng..." />
                    <Field label="Nơi làm việc" value={form.workplace} onChange={set('workplace')} placeholder="Công ty / Trường học..." />
                </View>

                {/* Địa chỉ */}
                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>📍 Địa chỉ</Text>
                    <Field label="Địa chỉ thường trú" value={form.permanentAddress} onChange={set('permanentAddress')} placeholder="Số nhà, đường, phường, quận, tỉnh..." multiline />
                    <Field label="Địa chỉ tạm trú" value={form.temporaryAddress} onChange={set('temporaryAddress')} placeholder="Để trống nếu giống thường trú" multiline />
                </View>

                {/* Phương tiện */}
                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>🏍️ Phương tiện</Text>
                    <Field label="Loại xe" value={form.vehicleType} onChange={set('vehicleType')} placeholder="Xe máy / Ô tô / Xe đạp..." />
                    <Field label="Biển số xe" value={form.vehiclePlate} onChange={set('vehiclePlate')} placeholder="51A-12345" />
                </View>

                {/* Liên hệ khẩn cấp */}
                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>🆘 Liên hệ khẩn cấp</Text>
                    <Field label="Người liên hệ" value={form.emergencyContact} onChange={set('emergencyContact')} placeholder="Tên người thân..." />
                    <Field label="Số điện thoại KCấp" value={form.emergencyPhone} onChange={set('emergencyPhone')} placeholder="0901234567" keyboard="phone-pad" />
                </View>

                {/* Ghi chú */}
                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>📝 Ghi chú</Text>
                    <Field label="Ghi chú" value={form.note} onChange={set('note')} placeholder="Ghi chú thêm..." multiline />
                </View>

                <TouchableOpacity
                    style={[styles.saveBtn, isSaving && { opacity: 0.6 }]}
                    onPress={handleSave}
                    disabled={isSaving}
                >
                    {isSaving
                        ? <ActivityIndicator color="#fff" />
                        : <Text style={styles.saveBtnText}>💾 Lưu thông tin</Text>
                    }
                </TouchableOpacity>

            </ScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    header: {
        flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
        backgroundColor: '#FFFFFF', paddingHorizontal: 16,
        paddingTop: 56, paddingBottom: 14,
        borderBottomWidth: 1, borderBottomColor: '#E5E7EB',
    },
    backBtn: { fontSize: 15, color: APP_COLORS.primary, fontFamily: FONTS.medium },
    headerTitle: { fontSize: 17, fontFamily: FONTS.bold, color: APP_COLORS.text },
    form: { padding: 16, paddingBottom: 48 },
    section: { backgroundColor: '#FFFFFF', borderRadius: 14, padding: 16, marginBottom: 14, elevation: 2 },
    sectionTitle: { fontSize: 15, fontFamily: FONTS.bold, color: APP_COLORS.text, marginBottom: 14, paddingLeft: 10, borderLeftWidth: 3, borderLeftColor: APP_COLORS.primary },
    fieldGroup: { marginBottom: 14 },
    label: { fontSize: 13, fontFamily: FONTS.semiBold, color: APP_COLORS.text, marginBottom: 6 },
    input: {
        borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 9,
        paddingHorizontal: 12, paddingVertical: 11,
        fontSize: 14, color: APP_COLORS.text, backgroundColor: '#FAFAFA',
    },
    textarea: { height: 80, textAlignVertical: 'top' },
    saveBtn: { backgroundColor: APP_COLORS.primary, borderRadius: 12, paddingVertical: 16, alignItems: 'center', marginTop: 4 },
    saveBtnText: { color: '#FFFFFF', fontSize: 16, fontFamily: FONTS.bold },
});
