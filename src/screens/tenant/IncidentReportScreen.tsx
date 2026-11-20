// src/screens/tenant/IncidentReportScreen.tsx

import React, { useState, useEffect } from 'react';
import {
    View, Text, TextInput, TouchableOpacity, StyleSheet,
    ScrollView, Alert, ActivityIndicator,
} from 'react-native';
import { collection, query, where, getDocs } from 'firebase/firestore';

import { reportIncident } from '../../services/notification.service';
import { useAppSelector } from '../../store';
import RoomImagePicker from '../../components/room/RoomImagePicker';
import { APP_COLORS, COLLECTIONS } from '../../config/constants';
import { db } from '../../config/firebase';
import { FONTS } from '../../config/constants';

const BUILDING_ID = 'building_default';

const INCIDENT_TYPES = [
    { key: 'electrical', label: '⚡ Điện', color: APP_COLORS.warning },
    { key: 'plumbing', label: '💧 Nước', color: '#0EA5E9' },
    { key: 'furniture', label: '🪑 Nội thất', color: '#8B5CF6' },
    { key: 'security', label: '🔒 An ninh', color: APP_COLORS.danger },
    { key: 'other', label: '⚙️ Khác', color: APP_COLORS.gray },
] as const;

const SEVERITIES = [
    { key: 'low', label: 'Nhẹ', color: APP_COLORS.success },
    { key: 'medium', label: 'Trung bình', color: APP_COLORS.warning },
    { key: 'high', label: 'Nghiêm trọng', color: '#F97316' },
    { key: 'critical', label: 'Khẩn cấp', color: APP_COLORS.danger },
] as const;

export default function IncidentReportScreen({ navigation }: any) {
    const { user } = useAppSelector((s) => s.auth);

    // FIX: Lấy roomId và adminUid từ Firestore thay vì placeholder
    const [roomId, setRoomId] = useState('');
    const [adminUid, setAdminUid] = useState('');
    const [loadingInfo, setLoadingInfo] = useState(true);

    const [title, setTitle] = useState('');
    const [description, setDescription] = useState('');
    const [type, setType] = useState<typeof INCIDENT_TYPES[number]['key']>('other');
    const [severity, setSeverity] = useState<typeof SEVERITIES[number]['key']>('medium');
    const [images, setImages] = useState<string[]>([]);
    const [isSaving, setIsSaving] = useState(false);

    // Lấy hợp đồng của tenant để biết roomId
    // Lấy admin UID từ collection users
    useEffect(() => {
        if (!user?.uid) return;
        (async () => {
            try {
                // Lấy hợp đồng active của tenant
                const contractSnap = await getDocs(query(
                    collection(db, COLLECTIONS.CONTRACTS),
                    where('tenantId', '==', user.uid),
                    where('status', '==', 'active')
                ));
                if (!contractSnap.empty) {
                    setRoomId(contractSnap.docs[0].data().roomId ?? '');
                }

                // Lấy UID của admin (role = admin)
                const adminSnap = await getDocs(query(
                    collection(db, COLLECTIONS.USERS),
                    where('role', '==', 'admin')
                ));
                if (!adminSnap.empty) {
                    setAdminUid(adminSnap.docs[0].id);
                }
            } catch (e) {
                console.error('Load contract/admin info:', e);
            } finally {
                setLoadingInfo(false);
            }
        })();
    }, [user?.uid]);

    const handleSubmit = async () => {
        if (!title.trim()) { Alert.alert('Thiếu thông tin', 'Nhập tiêu đề sự cố.'); return; }
        if (!description.trim()) { Alert.alert('Thiếu thông tin', 'Mô tả sự cố chi tiết hơn.'); return; }
        if (!roomId) {
            Alert.alert('Lỗi', 'Không tìm thấy thông tin phòng. Bạn có hợp đồng đang hiệu lực không?');
            return;
        }

        setIsSaving(true);
        try {
            await reportIncident({
                roomId,
                buildingId: BUILDING_ID,  // FIX: dùng đúng buildingId
                reportedBy: user!.uid,
                title,
                description,
                type,
                severity,
                imageUris: images,
                adminUid: adminUid || user!.uid, // fallback nếu không tìm thấy admin
            });

            Alert.alert(
                '✅ Đã gửi báo cáo',
                'Quản lý sẽ xem xét và phản hồi sớm nhất.',
                [{ text: 'OK', onPress: () => navigation.goBack() }]
            );
        } catch (e: any) {
            Alert.alert('Lỗi', e.message);
        } finally {
            setIsSaving(false);
        }
    };

    if (loadingInfo) {
        return (
            <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
                <ActivityIndicator size="large" color={APP_COLORS.primary} />
                <Text style={{ color: APP_COLORS.textMuted, marginTop: 8 }}>Đang tải thông tin...</Text>
            </View>
        );
    }

    return (
        <View style={{ flex: 1, backgroundColor: APP_COLORS.grayLight }}>
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()}>
                    <Text style={styles.backBtn}>← Quay lại</Text>
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Báo sự cố</Text>
                <View style={{ width: 70 }} />
            </View>

            <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">

                {/* Thông tin phòng */}
                {roomId ? (
                    <View style={styles.roomInfo}>
                        <Text style={styles.roomInfoText}>🚪 Báo cáo cho phòng: {roomId.slice(0, 12)}...</Text>
                    </View>
                ) : (
                    <View style={styles.roomWarning}>
                        <Text style={styles.roomWarningText}>⚠️ Không tìm thấy phòng — Cần có hợp đồng đang hiệu lực</Text>
                    </View>
                )}

                {/* Loại sự cố */}
                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>Loại sự cố</Text>
                    <View style={styles.typeRow}>
                        {INCIDENT_TYPES.map((t) => (
                            <TouchableOpacity
                                key={t.key}
                                style={[styles.typeBtn, type === t.key && { borderColor: t.color, backgroundColor: t.color + '15' }]}
                                onPress={() => setType(t.key)}
                            >
                                <Text style={[styles.typeBtnText, type === t.key && { color: t.color, fontFamily: FONTS.bold }]}>
                                    {t.label}
                                </Text>
                            </TouchableOpacity>
                        ))}
                    </View>
                </View>

                {/* Mức độ */}
                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>Mức độ nghiêm trọng</Text>
                    <View style={styles.sevRow}>
                        {SEVERITIES.map((s) => (
                            <TouchableOpacity
                                key={s.key}
                                style={[styles.sevBtn, severity === s.key && { backgroundColor: s.color }]}
                                onPress={() => setSeverity(s.key)}
                            >
                                <Text style={[styles.sevText, severity === s.key && styles.sevTextActive]}>
                                    {s.label}
                                </Text>
                            </TouchableOpacity>
                        ))}
                    </View>
                </View>

                {/* Mô tả */}
                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>Mô tả sự cố</Text>
                    <View style={styles.fieldGroup}>
                        <Text style={styles.label}>Tiêu đề *</Text>
                        <TextInput
                            style={styles.input}
                            value={title}
                            onChangeText={setTitle}
                            placeholder="VD: Bóng đèn phòng ngủ bị hỏng"
                            placeholderTextColor={APP_COLORS.textMuted}
                        />
                    </View>
                    <View style={styles.fieldGroup}>
                        <Text style={styles.label}>Chi tiết *</Text>
                        <TextInput
                            style={[styles.input, styles.textarea]}
                            value={description}
                            onChangeText={setDescription}
                            placeholder="Mô tả cụ thể vị trí, tình trạng, thời gian phát hiện..."
                            placeholderTextColor={APP_COLORS.textMuted}
                            multiline numberOfLines={4}
                        />
                    </View>
                </View>

                {/* Ảnh */}
                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>Ảnh minh chứng (tùy chọn)</Text>
                    <RoomImagePicker images={images} onChange={setImages} maxImages={3} />
                </View>

                {/* Cảnh báo khẩn cấp */}
                {severity === 'critical' && (
                    <View style={styles.urgentBox}>
                        <Text style={styles.urgentTitle}>⚠️ Sự cố khẩn cấp</Text>
                        <Text style={styles.urgentText}>
                            Nếu có nguy hiểm đến tính mạng hoặc tài sản, hãy liên hệ trực tiếp với quản lý hoặc gọi 114 (PCCC) / 113 (Công an).
                        </Text>
                    </View>
                )}

                <TouchableOpacity
                    style={[styles.saveBtn, (isSaving || !roomId) && styles.saveBtnDisabled]}
                    onPress={handleSubmit}
                    disabled={isSaving || !roomId}
                >
                    {isSaving
                        ? <ActivityIndicator color="#fff" />
                        : <Text style={styles.saveBtnText}>Gửi báo cáo sự cố</Text>
                    }
                </TouchableOpacity>
            </ScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    header: {
        flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
        backgroundColor: APP_COLORS.white, paddingHorizontal: 16,
        paddingTop: 56, paddingBottom: 14,
        borderBottomWidth: 1, borderBottomColor: APP_COLORS.border,
    },
    backBtn: { fontSize: 15, color: APP_COLORS.primary },
    headerTitle: { fontSize: 17, fontFamily: FONTS.bold, color: APP_COLORS.text },
    form: { padding: 16, paddingBottom: 40 },

    roomInfo: {
        backgroundColor: '#F0FDF4', borderRadius: 10, padding: 12, marginBottom: 12,
        borderWidth: 1, borderColor: '#BBF7D0',
    },
    roomInfoText: { fontSize: 13, color: '#166534', fontFamily: FONTS.semiBold },

    roomWarning: {
        backgroundColor: '#FEF2F2', borderRadius: 10, padding: 12, marginBottom: 12,
        borderWidth: 1, borderColor: '#FECACA',
    },
    roomWarningText: { fontSize: 13, color: '#991B1B', fontFamily: FONTS.semiBold },

    section: {
        backgroundColor: APP_COLORS.white, borderRadius: 14, padding: 16,
        marginBottom: 14, elevation: 2,
    },
    sectionTitle: {
        fontSize: 15, fontFamily: FONTS.bold, color: APP_COLORS.text,
        marginBottom: 14, borderLeftWidth: 3,
        borderLeftColor: APP_COLORS.danger, paddingLeft: 10,
    },
    typeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    typeBtn: {
        paddingHorizontal: 14, paddingVertical: 9,
        borderRadius: 20, borderWidth: 1.5, borderColor: APP_COLORS.border,
    },
    typeBtnText: { fontSize: 13, color: APP_COLORS.textMuted },
    sevRow: { flexDirection: 'row', gap: 8 },
    sevBtn: {
        flex: 1, paddingVertical: 10, borderRadius: 8,
        borderWidth: 1, borderColor: APP_COLORS.border,
        alignItems: 'center', backgroundColor: APP_COLORS.white,
    },
    sevText: { fontSize: 12, color: APP_COLORS.textMuted },
    sevTextActive: { color: '#fff', fontFamily: FONTS.bold },
    fieldGroup: { marginBottom: 14 },
    label: { fontSize: 13, fontFamily: FONTS.semiBold, color: APP_COLORS.text, marginBottom: 6 },
    input: {
        borderWidth: 1, borderColor: APP_COLORS.border, borderRadius: 9,
        paddingHorizontal: 12, paddingVertical: 11, fontSize: 14, color: APP_COLORS.text,
    },
    textarea: { height: 100, textAlignVertical: 'top' },
    urgentBox: {
        backgroundColor: '#FEF2F2', borderRadius: 12,
        padding: 14, marginBottom: 14,
        borderWidth: 1, borderColor: APP_COLORS.danger,
    },
    urgentTitle: { fontSize: 14, fontFamily: FONTS.bold, color: APP_COLORS.danger, marginBottom: 6 },
    urgentText: { fontSize: 13, color: APP_COLORS.danger, lineHeight: 20 },
    saveBtn: {
        backgroundColor: APP_COLORS.danger, borderRadius: 12,
        paddingVertical: 16, alignItems: 'center',
    },
    saveBtnDisabled: { backgroundColor: APP_COLORS.gray },
    saveBtnText: { color: '#fff', fontSize: 16, fontFamily: FONTS.bold },
});
