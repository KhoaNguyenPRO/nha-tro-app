// src/screens/admin/contracts/ContractFormScreen.tsx
// Thêm: upload ảnh CCCD mặt trước + mặt sau lên Cloudinary

import React, { useEffect, useState } from 'react';
import {
    View, Text, TextInput, TouchableOpacity, StyleSheet,
    ScrollView, Alert, ActivityIndicator, Image,
} from 'react-native';
import { useForm, Controller } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import * as yup from 'yup';
import {
    collection, query, where, getDocs,
    addDoc, serverTimestamp,
} from 'firebase/firestore';

import { createContract, generateContractCode } from '../../../services/contract.service';
import { getRoomById } from '../../../services/room.service';
import { useAppSelector } from '../../../store';
import { APP_COLORS, COLLECTIONS, FONTS } from '../../../config/constants';
import { db } from '../../../config/firebase';
import {
    pickSingleImage,
    takePhoto,
    uploadImageToCloudinary,
} from '../../../services/cloudinary.service';

const schema = yup.object({
    tenantEmail: yup.string().email('Email không hợp lệ').required('Nhập email người thuê'),
    tenantName: yup.string().required('Nhập họ tên người thuê'),
    tenantPhone: yup.string().required('Nhập số điện thoại'),
    cccdNumber: yup.string().min(9, 'CCCD tối thiểu 9 số').required('Nhập số CCCD'),
    occupation: yup.string().default(''),
    vehiclePlate: yup.string().default(''),
    monthlyRent: yup.number().typeError('Phải là số').min(1).required('Nhập giá thuê'),
    depositAmount: yup.number().typeError('Phải là số').min(0).required('Nhập tiền cọc'),
    startDate: yup.string().required('Nhập ngày bắt đầu'),
    endDate: yup.string().required('Nhập ngày kết thúc'),
    paymentDueDay: yup.number().typeError('Phải là số').min(1).max(28).required('Nhập ngày đóng tiền'),
    electricPrice: yup.number().typeError('Phải là số').min(0).required('Nhập giá điện'),
    waterPrice: yup.number().typeError('Phải là số').min(0).required('Nhập giá nước'),
    terms: yup.string().default(''),
});

type FormData = yup.InferType<typeof schema>;

// ── Component chọn ảnh CCCD ──────────────────────────────
function CccdImagePicker({
    label, uri, onPick,
}: {
    label: string; uri: string | null; onPick: (uri: string) => void;
}) {
    const handlePick = () => {
        Alert.alert(label, 'Chọn nguồn ảnh', [
            {
                text: 'Thư viện', onPress: async () => {
                    try {
                        const u = await pickSingleImage();
                        if (u) onPick(u);
                    } catch (e: any) { Alert.alert('Lỗi', e.message); }
                }
            },
            {
                text: 'Chụp ảnh', onPress: async () => {
                    try {
                        const u = await takePhoto();
                        if (u) onPick(u);
                    } catch (e: any) { Alert.alert('Lỗi', e.message); }
                }
            },
            { text: 'Hủy', style: 'cancel' },
        ]);
    };

    return (
        <TouchableOpacity
            style={[st.cccdBox, uri && st.cccdBoxFilled]}
            onPress={handlePick}
            activeOpacity={0.8}
        >
            {uri ? (
                <>
                    <Image source={{ uri }} style={st.cccdImg} resizeMode="cover" />
                    <View style={st.cccdOverlay}>
                        <Text style={st.cccdOverlayTxt}>Nhấn để đổi</Text>
                    </View>
                    <View style={st.cccdDone}>
                        <Text style={st.cccdDoneTxt}>✓ Đã chọn</Text>
                    </View>
                </>
            ) : (
                <View style={st.cccdEmpty}>
                    <Text style={st.cccdEmptyIcon}>📷</Text>
                    <Text style={st.cccdEmptyTitle}>{label}</Text>
                    <Text style={st.cccdEmptySub}>Nhấn để chọn hoặc chụp ảnh</Text>
                </View>
            )}
        </TouchableOpacity>
    );
}

export default function ContractFormScreen({ navigation, route }: any) {
    const { roomId, buildingId } = route.params ?? {};
    const { user } = useAppSelector((s) => s.auth);

    const [isSaving, setIsSaving] = useState(false);
    const [progress, setProgress] = useState('');
    const [tenantUid, setTenantUid] = useState<string | null>(null);
    const [tenantName, setTenantName_] = useState('');
    const [checkingTenant, setCheckingTenant] = useState(false);

    // CCCD images (local URI, chưa upload)
    const [roomNumber, setRoomNumber] = useState('');
    const [cccdFrontUri, setCccdFrontUri] = useState<string | null>(null);
    const [cccdBackUri, setCccdBackUri] = useState<string | null>(null);

    // Load roomNumber để hiển thị và lưu vào hợp đồng
    useEffect(() => {
        if (!roomId) return;
        getRoomById(roomId).then(r => {
            if (r) setRoomNumber(r.roomNumber ?? '');
        }).catch(() => { });
    }, [roomId]);

    const { control, handleSubmit, formState: { errors }, watch } = useForm<FormData>({
        resolver: yupResolver(schema),
        defaultValues: {
            monthlyRent: 2000000,
            depositAmount: 2000000,
            paymentDueDay: 5,
            electricPrice: 3500,
            waterPrice: 15000,
            terms: [
                'Người thuê có trách nhiệm giữ gìn tài sản.',
                'Không gây ồn ào sau 22h.',
                'Không nuôi thú cưng.',
                'Thông báo trước 30 ngày khi muốn rời phòng.',
            ].join('\n'),
        },
    });

    // ── Tìm UID tenant từ email ────────────────────────────
    const lookupTenant = async (email: string) => {
        if (!email || !email.includes('@')) return;
        setCheckingTenant(true);
        setTenantUid(null);
        try {
            const q = query(collection(db, COLLECTIONS.USERS), where('email', '==', email.trim()));
            const snap = await getDocs(q);
            if (snap.empty) {
                Alert.alert('Không tìm thấy', `Không có tài khoản với email:\n${email}`);
            } else {
                const d = snap.docs[0].data();
                if (d.role !== 'tenant') {
                    Alert.alert('Sai vai trò', `Tài khoản này có role: ${d.role}`);
                } else {
                    setTenantUid(snap.docs[0].id);
                    setTenantName_(d.displayName ?? '');
                    Alert.alert('✅ Tìm thấy', `Đã xác nhận: ${d.displayName ?? email}`);
                }
            }
        } catch (e: any) {
            Alert.alert('Lỗi', e.message);
        } finally {
            setCheckingTenant(false);
        }
    };

    // ── Submit ─────────────────────────────────────────────
    const onSubmit = async (data: FormData) => {
        if (!roomId) { Alert.alert('⚠️ Chưa chọn phòng'); return; }
        if (!tenantUid) { Alert.alert('⚠️ Chưa xác nhận người thuê'); return; }

        setIsSaving(true);
        try {
            const bldId = buildingId ?? 'building_default';
            let cccdFrontUrl = '';
            let cccdBackUrl = '';

            // Upload ảnh CCCD lên Cloudinary folder khome/cccd/
            if (cccdFrontUri) {
                setProgress('Đang upload CCCD mặt trước...');
                cccdFrontUrl = await uploadImageToCloudinary(cccdFrontUri, 'khome/cccd');
            }
            if (cccdBackUri) {
                setProgress('Đang upload CCCD mặt sau...');
                cccdBackUrl = await uploadImageToCloudinary(cccdBackUri, 'khome/cccd');
            }

            setProgress('Đang tạo hợp đồng...');
            const contractCode = generateContractCode();

            await createContract({
                contractData: {
                    contractCode,
                    roomId,
                    buildingId: bldId,
                    tenantId: tenantUid,
                    ownerId: user!.uid,
                    startDate: new Date(data.startDate + 'T00:00:00') as any,
                    endDate: new Date(data.endDate + 'T00:00:00') as any,
                    monthlyRent: data.monthlyRent,
                    depositAmount: data.depositAmount,
                    depositPaidDate: new Date() as any,
                    paymentDueDay: data.paymentDueDay,
                    electricPrice: data.electricPrice,
                    waterPrice: data.waterPrice,
                    terms: data.terms ?? '',
                    status: 'active',
                    terminationReason: '',
                    terminationDate: null,
                    renewedFromId: null,
                    tenantName: data.tenantName,
                    roomNumber: roomNumber,
                },
                cccdFrontUri: cccdFrontUri ?? '',
                cccdBackUri: cccdBackUri ?? '',
                contractImageUri: undefined,
                onProgress: (step: string) => setProgress(`Đang xử lý ${step}...`),
            });

            // Lưu thông tin tenant vào collection tenants
            setProgress('Đang lưu thông tin người thuê...');
            await addDoc(collection(db, COLLECTIONS.TENANTS), {
                userId: tenantUid,
                roomId,
                buildingId: bldId,
                fullName: data.tenantName,
                cccdNumber: data.cccdNumber,
                cccdFrontUrl,
                cccdBackUrl,
                cccdIssuedDate: null,
                cccdIssuedPlace: '',
                permanentAddress: '',
                temporaryAddress: '',
                occupation: data.occupation ?? '',
                workplace: '',
                vehicleType: '',
                vehiclePlate: data.vehiclePlate ?? '',
                emergencyContact: '',
                emergencyPhone: '',
                moveInDate: new Date(data.startDate + 'T00:00:00') as any,
                moveOutDate: null,
                status: 'active',
                note: '',
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
            });

            Alert.alert(
                '✅ Thành công',
                `Hợp đồng đã được tạo.${cccdFrontUrl || cccdBackUrl ? '\nẢnh CCCD đã lưu lên Cloudinary.' : ''}`,
                [{ text: 'OK', onPress: () => navigation.goBack() }]
            );
        } catch (e: any) {
            Alert.alert('❌ Lỗi', e.message ?? 'Có lỗi xảy ra.');
        } finally {
            setIsSaving(false);
            setProgress('');
        }
    };

    const Field = ({ name, label, placeholder, keyboard, multiline }: {
        name: keyof FormData; label: string;
        placeholder?: string; keyboard?: any; multiline?: boolean;
    }) => (
        <View style={st.fieldGroup}>
            <Text style={st.label}>{label}</Text>
            <Controller control={control} name={name}
                render={({ field: { onChange, onBlur, value } }) => (
                    <TextInput
                        style={[st.input, multiline && st.textarea, (errors as any)[name] && st.inputError]}
                        placeholder={placeholder}
                        placeholderTextColor={APP_COLORS.textMuted}
                        keyboardType={keyboard ?? 'default'}
                        multiline={multiline}
                        numberOfLines={multiline ? 4 : 1}
                        textAlignVertical={multiline ? 'top' : 'center'}
                        onBlur={onBlur} onChangeText={onChange}
                        value={String(value ?? '')}
                    />
                )}
            />
            {(errors as any)[name] && (
                <Text style={st.errorText}>⚠ {(errors as any)[name]?.message}</Text>
            )}
        </View>
    );

    const emailValue = watch('tenantEmail');

    return (
        <View style={{ flex: 1, backgroundColor: '#F9FAFB' }}>
            <View style={st.header}>
                <TouchableOpacity onPress={() => navigation.goBack()}>
                    <Text style={st.backBtn}>← Quay lại</Text>
                </TouchableOpacity>
                <Text style={st.headerTitle}>Tạo hợp đồng</Text>
                <View style={{ width: 70 }} />
            </View>

            <ScrollView contentContainerStyle={st.form} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>

                {/* Phòng */}
                {roomId ? (
                    <View style={st.roomBadge}><Text style={st.roomBadgeText}>🚪 Phòng {roomNumber || (roomId?.slice(0, 10) + '...')}</Text></View>
                ) : (
                    <View style={st.roomWarning}><Text style={st.roomWarningText}>⚠️ Chưa chọn phòng</Text></View>
                )}

                {/* Tìm tenant */}
                <View style={st.section}>
                    <Text style={st.sectionTitle}>🔍 Tìm tài khoản người thuê</Text>
                    <Text style={st.label}>Email người thuê *</Text>
                    <View style={st.emailRow}>
                        <View style={{ flex: 1 }}>
                            <Controller control={control} name="tenantEmail"
                                render={({ field: { onChange, onBlur, value } }) => (
                                    <TextInput
                                        style={[st.input, errors.tenantEmail && st.inputError]}
                                        placeholder="tenant@example.com"
                                        placeholderTextColor={APP_COLORS.textMuted}
                                        keyboardType="email-address"
                                        autoCapitalize="none"
                                        onBlur={onBlur} onChangeText={onChange} value={value ?? ''}
                                    />
                                )}
                            />
                            {errors.tenantEmail && <Text style={st.errorText}>⚠ {errors.tenantEmail.message}</Text>}
                        </View>
                        <TouchableOpacity
                            style={[st.findBtn, checkingTenant && { opacity: 0.6 }]}
                            onPress={() => lookupTenant(emailValue ?? '')}
                            disabled={checkingTenant}
                        >
                            {checkingTenant
                                ? <ActivityIndicator size="small" color="#fff" />
                                : <Text style={st.findBtnText}>Tìm</Text>
                            }
                        </TouchableOpacity>
                    </View>
                    {tenantUid && (
                        <View style={st.tenantFound}>
                            <Text style={st.tenantFoundText}>✅ Đã xác nhận: {tenantName} · UID: {tenantUid.slice(0, 12)}...</Text>
                        </View>
                    )}
                    <View style={st.tipBox}>
                        <Text style={st.tipText}>💡 Người thuê phải đăng ký tài khoản với role "tenant" trước.</Text>
                    </View>
                </View>

                {/* Thông tin người thuê */}
                <View style={st.section}>
                    <Text style={st.sectionTitle}>👤 Thông tin người thuê</Text>
                    <Field name="tenantName" label="Họ và tên *" placeholder="Nguyễn Văn A" />
                    <Field name="tenantPhone" label="Số điện thoại *" placeholder="0901234567" keyboard="phone-pad" />
                    <Field name="cccdNumber" label="Số CCCD / CMND *" placeholder="079201XXXXXX" keyboard="numeric" />
                    <Field name="occupation" label="Nghề nghiệp" placeholder="Sinh viên / Nhân viên..." />
                    <Field name="vehiclePlate" label="Biển số xe (nếu có)" placeholder="51A-12345" />
                </View>

                {/* ── ẢNH CCCD (CLOUDINARY) ──────────────────── */}
                <View style={st.section}>
                    <Text style={st.sectionTitle}>🪪 Ảnh CCCD (upload Cloudinary)</Text>
                    <Text style={st.cccdNote}>
                        Ảnh được upload lên Cloudinary folder khome/cccd/ và lưu vào hợp đồng.
                    </Text>
                    <View style={st.cccdRow}>
                        <View style={{ flex: 1 }}>
                            <Text style={st.cccdLabel}>Mặt trước</Text>
                            <CccdImagePicker
                                label="Mặt trước CCCD"
                                uri={cccdFrontUri}
                                onPick={setCccdFrontUri}
                            />
                        </View>
                        <View style={{ flex: 1 }}>
                            <Text style={st.cccdLabel}>Mặt sau</Text>
                            <CccdImagePicker
                                label="Mặt sau CCCD"
                                uri={cccdBackUri}
                                onPick={setCccdBackUri}
                            />
                        </View>
                    </View>
                </View>

                {/* Thời hạn */}
                <View style={st.section}>
                    <Text style={st.sectionTitle}>📅 Thời hạn hợp đồng</Text>
                    <View style={st.row2}>
                        <View style={{ flex: 1 }}><Field name="startDate" label="Ngày bắt đầu *" placeholder="2025-01-01" /></View>
                        <View style={{ flex: 1 }}><Field name="endDate" label="Ngày kết thúc *" placeholder="2026-01-01" /></View>
                    </View>
                    <Field name="paymentDueDay" label="Ngày đóng tiền (1-28) *" placeholder="5" keyboard="numeric" />
                </View>

                {/* Tài chính */}
                <View style={st.section}>
                    <Text style={st.sectionTitle}>💰 Tài chính</Text>
                    <Field name="monthlyRent" label="Giá thuê/tháng (₫) *" placeholder="2000000" keyboard="numeric" />
                    <Field name="depositAmount" label="Tiền đặt cọc (₫) *" placeholder="2000000" keyboard="numeric" />
                    <View style={st.row2}>
                        <View style={{ flex: 1 }}><Field name="electricPrice" label="Giá điện (₫/kWh) *" placeholder="3500" keyboard="numeric" /></View>
                        <View style={{ flex: 1 }}><Field name="waterPrice" label="Giá nước (₫/m³) *" placeholder="15000" keyboard="numeric" /></View>
                    </View>
                </View>

                {/* Điều khoản */}
                <View style={st.section}>
                    <Text style={st.sectionTitle}>📜 Điều khoản</Text>
                    <Field name="terms" label="Nội dung điều khoản" multiline />
                </View>

                {isSaving && (
                    <View style={st.progressBox}>
                        <ActivityIndicator size="small" color={APP_COLORS.primary} />
                        <Text style={st.progressText}>{progress}</Text>
                    </View>
                )}

                <TouchableOpacity
                    style={[st.saveBtn, (isSaving || !roomId || !tenantUid) && st.saveBtnDisabled]}
                    onPress={handleSubmit(onSubmit)}
                    disabled={isSaving || !roomId || !tenantUid}
                >
                    {isSaving
                        ? <ActivityIndicator color="#fff" />
                        : <Text style={st.saveBtnText}>✓ Tạo hợp đồng</Text>
                    }
                </TouchableOpacity>

                {!tenantUid && (
                    <Text style={st.hintText}>* Nhập email và nhấn "Tìm" để kích hoạt nút tạo hợp đồng</Text>
                )}
            </ScrollView>
        </View>
    );
}

const st = StyleSheet.create({
    header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#FFFFFF', paddingHorizontal: 16, paddingTop: 56, paddingBottom: 14, borderBottomWidth: 1, borderBottomColor: '#E5E7EB' },
    backBtn: { fontSize: 15, color: APP_COLORS.primary, fontFamily: FONTS.medium },
    headerTitle: { fontSize: 17, fontFamily: FONTS.bold, color: APP_COLORS.text },
    form: { padding: 16, paddingBottom: 48 },

    roomBadge: { backgroundColor: '#F0FDF4', borderRadius: 10, padding: 12, marginBottom: 14, borderWidth: 1, borderColor: '#BBF7D0' },
    roomBadgeText: { fontSize: 13, color: '#166534', fontFamily: FONTS.semiBold },
    roomWarning: { backgroundColor: '#FEF2F2', borderRadius: 10, padding: 12, marginBottom: 14, borderWidth: 1, borderColor: '#FECACA' },
    roomWarningText: { fontSize: 13, color: '#991B1B', fontFamily: FONTS.semiBold },

    section: { backgroundColor: '#FFFFFF', borderRadius: 14, padding: 16, marginBottom: 14, elevation: 2 },
    sectionTitle: { fontSize: 15, fontFamily: FONTS.bold, color: APP_COLORS.text, marginBottom: 14, paddingLeft: 10, borderLeftWidth: 3, borderLeftColor: APP_COLORS.primary },

    emailRow: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
    findBtn: { backgroundColor: APP_COLORS.primary, borderRadius: 9, paddingHorizontal: 16, paddingVertical: 12 },
    findBtnText: { color: '#fff', fontFamily: FONTS.bold, fontSize: 14 },
    tenantFound: { backgroundColor: '#F0FDF4', borderRadius: 8, padding: 10, marginTop: 8, borderWidth: 1, borderColor: '#BBF7D0' },
    tenantFoundText: { fontSize: 12, color: '#166534', fontFamily: FONTS.semiBold },
    tipBox: { backgroundColor: '#EFF6FF', borderRadius: 8, padding: 10, marginTop: 8, borderWidth: 1, borderColor: '#BFDBFE' },
    tipText: { fontSize: 12, color: '#1E40AF', lineHeight: 18 },

    // CCCD
    cccdNote: { fontSize: 12, color: APP_COLORS.textMuted, marginBottom: 12, lineHeight: 18 },
    cccdRow: { flexDirection: 'row', gap: 12 },
    cccdLabel: { fontSize: 12, fontFamily: FONTS.semiBold, color: APP_COLORS.text, marginBottom: 6, textAlign: 'center' },
    cccdBox: { height: 110, borderRadius: 10, borderWidth: 1.5, borderColor: APP_COLORS.border, borderStyle: 'dashed', overflow: 'hidden', backgroundColor: '#F9FAFB' },
    cccdBoxFilled: { borderStyle: 'solid', borderColor: '#16A34A' },
    cccdImg: { width: '100%', height: '100%' },
    cccdOverlay: { position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: 'rgba(0,0,0,0.35)', padding: 4, alignItems: 'center' },
    cccdOverlayTxt: { color: '#fff', fontSize: 11, fontFamily: FONTS.medium },
    cccdDone: { position: 'absolute', top: 4, right: 4, backgroundColor: '#16A34A', borderRadius: 4, paddingHorizontal: 5, paddingVertical: 2 },
    cccdDoneTxt: { color: '#fff', fontSize: 10, fontFamily: FONTS.bold },
    cccdEmpty: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 4, padding: 8 },
    cccdEmptyIcon: { fontSize: 22 },
    cccdEmptyTitle: { fontSize: 12, fontFamily: FONTS.semiBold, color: APP_COLORS.primary, textAlign: 'center' },
    cccdEmptySub: { fontSize: 10, color: APP_COLORS.textMuted, textAlign: 'center' },

    row2: { flexDirection: 'row', gap: 12 },
    fieldGroup: { marginBottom: 14 },
    label: { fontSize: 13, fontFamily: FONTS.semiBold, color: APP_COLORS.text, marginBottom: 6 },
    input: { borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 9, paddingHorizontal: 12, paddingVertical: 11, fontSize: 14, color: APP_COLORS.text, backgroundColor: '#FFFFFF' },
    textarea: { height: 100, textAlignVertical: 'top' },
    inputError: { borderColor: APP_COLORS.danger },
    errorText: { fontSize: 12, color: APP_COLORS.danger, marginTop: 4 },

    progressBox: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#EFF6FF', borderRadius: 10, padding: 14, marginBottom: 14 },
    progressText: { fontSize: 13, color: APP_COLORS.primary },
    saveBtn: { backgroundColor: APP_COLORS.primary, borderRadius: 12, paddingVertical: 16, alignItems: 'center' },
    saveBtnDisabled: { backgroundColor: APP_COLORS.gray },
    saveBtnText: { color: '#FFFFFF', fontSize: 16, fontFamily: FONTS.bold },
    hintText: { fontSize: 12, color: APP_COLORS.textMuted, textAlign: 'center', marginTop: 8 },
});
