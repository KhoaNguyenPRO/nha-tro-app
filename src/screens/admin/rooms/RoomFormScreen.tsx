// src/screens/admin/rooms/RoomFormScreen.tsx
// Tích hợp Cloudinary upload ảnh phòng

import React, { useState } from 'react';
import {
    View, Text, TextInput, TouchableOpacity, StyleSheet,
    ScrollView, Alert, ActivityIndicator, Image,
} from 'react-native';
import { useForm, Controller } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import * as yup from 'yup';

import { createRoom, updateRoom } from '../../../services/room.service';
import { useAppSelector } from '../../../store';
import { Room } from '../../../types';
import { APP_COLORS, FONTS } from '../../../config/constants';
import {
    pickMultipleImages,
    uploadMultipleImages,
} from '../../../services/cloudinary.service';

const schema = yup.object({
    roomNumber: yup.string().required('Nhập số phòng'),
    floor: yup.number().min(1).required('Nhập tầng'),
    area: yup.number().min(5, 'Diện tích tối thiểu 5m²').required('Nhập diện tích'),
    maxTenants: yup.number().min(1).required('Nhập số người tối đa'),
    monthlyRent: yup.number().min(100000, 'Giá thuê tối thiểu 100,000đ').required('Nhập giá thuê'),
    depositAmount: yup.number().min(0).required('Nhập tiền đặt cọc'),
    electricMeterCode: yup.string().required('Nhập mã đồng hồ điện'),
    waterMeterCode: yup.string().required('Nhập mã đồng hồ nước'),
    description: yup.string().default(''),
});

type FormData = yup.InferType<typeof schema>;

export default function RoomFormScreen({ navigation, route }: any) {
    const editRoom: Room | null = route.params?.room ?? null;
    const { user } = useAppSelector((s) => s.auth);
    const buildingId = 'building_default';

    // localImages  = URI ảnh mới chọn từ thiết bị (chưa upload)
    // savedImages  = URL Cloudinary đã có (của phòng đang sửa)
    const [localImages, setLocalImages] = useState<string[]>([]);
    const [savedImages, setSavedImages] = useState<string[]>(editRoom?.images ?? []);
    const [uploading, setUploading] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [roomType, setRoomType] = useState<Room['roomType']>(editRoom?.roomType ?? 'single');
    const [direction, setDirection] = useState<Room['direction']>(editRoom?.direction ?? 'east');

    const { control, handleSubmit, formState: { errors } } = useForm<FormData>({
        resolver: yupResolver(schema),
        defaultValues: {
            roomNumber: editRoom?.roomNumber ?? '',
            floor: editRoom?.floor ?? 1,
            area: editRoom?.area ?? 20,
            maxTenants: editRoom?.maxTenants ?? 2,
            monthlyRent: editRoom?.monthlyRent ?? 2000000,
            depositAmount: editRoom?.depositAmount ?? 2000000,
            electricMeterCode: editRoom?.electricMeterCode ?? '',
            waterMeterCode: editRoom?.waterMeterCode ?? '',
            description: editRoom?.description ?? '',
        },
    });

    const totalImages = savedImages.length + localImages.length;

    // ── Chọn ảnh từ thư viện ─────────────────────────────
    const handlePickImages = async () => {
        try {
            const remaining = 5 - totalImages;
            if (remaining <= 0) { Alert.alert('Tối đa 5 ảnh'); return; }
            const uris = await pickMultipleImages(remaining);
            if (uris.length > 0) setLocalImages(prev => [...prev, ...uris]);
        } catch (e: any) {
            Alert.alert('Lỗi', e.message);
        }
    };

    // ── Submit ────────────────────────────────────────────
    const onSubmit = async (data: FormData) => {
        setIsSaving(true);
        try {
            let newUrls: string[] = [];

            // Upload ảnh mới lên Cloudinary folder khome/rooms/
            if (localImages.length > 0) {
                setUploading(true);
                newUrls = await uploadMultipleImages(localImages, 'khome/rooms');
                setUploading(false);
            }

            const allImages = [...savedImages, ...newUrls];

            const roomData = {
                ...data,
                buildingId,
                images: allImages,
                roomType,
                direction,
                status: editRoom?.status ?? 'available' as Room['status'],
                currentTenants: editRoom?.currentTenants ?? 0,
                currentElectricReading: editRoom?.currentElectricReading ?? 0,
                currentWaterReading: editRoom?.currentWaterReading ?? 0,
            };

            if (editRoom) {
                await updateRoom(editRoom.roomId, roomData, [], [], () => { });
                Alert.alert('✅ Thành công', 'Đã cập nhật thông tin phòng.');
            } else {
                await createRoom(roomData as any, [], () => { });
                Alert.alert(
                    '✅ Thành công',
                    `Đã thêm phòng mới${allImages.length > 0 ? ` kèm ${allImages.length} ảnh` : ''}.`
                );
            }
            navigation.goBack();
        } catch (e: any) {
            setUploading(false);
            Alert.alert('❌ Lỗi', e.message);
        } finally {
            setIsSaving(false);
        }
    };

    // ── UI Components ─────────────────────────────────────
    const Field = ({ name, label, placeholder, keyboard, multiline }: {
        name: keyof FormData; label: string;
        placeholder?: string; keyboard?: any; multiline?: boolean;
    }) => (
        <View style={st.fieldGroup}>
            <Text style={st.label}>{label}</Text>
            <Controller control={control} name={name}
                render={({ field: { onChange, onBlur, value } }) => (
                    <TextInput
                        style={[st.input, multiline && st.textarea, errors[name] && st.inputError]}
                        placeholder={placeholder}
                        placeholderTextColor={APP_COLORS.textMuted}
                        keyboardType={keyboard ?? 'default'}
                        multiline={multiline}
                        numberOfLines={multiline ? 3 : 1}
                        textAlignVertical={multiline ? 'top' : 'center'}
                        onBlur={onBlur} onChangeText={onChange}
                        value={String(value ?? '')}
                    />
                )}
            />
            {errors[name] && <Text style={st.errorText}>⚠ {(errors[name] as any)?.message}</Text>}
        </View>
    );

    const Segment = ({ label, value, options, onChange }: {
        label: string; value: string;
        options: { key: string; label: string }[];
        onChange: (v: any) => void;
    }) => (
        <View style={st.fieldGroup}>
            <Text style={st.label}>{label}</Text>
            <View style={st.segRow}>
                {options.map(o => (
                    <TouchableOpacity key={o.key}
                        style={[st.segBtn, value === o.key && st.segBtnActive]}
                        onPress={() => onChange(o.key)}
                    >
                        <Text style={[st.segText, value === o.key && st.segTextActive]}>{o.label}</Text>
                    </TouchableOpacity>
                ))}
            </View>
        </View>
    );

    return (
        <View style={{ flex: 1, backgroundColor: APP_COLORS.grayLight }}>
            {/* Header */}
            <View style={st.header}>
                <TouchableOpacity onPress={() => navigation.goBack()}>
                    <Text style={st.backBtn}>← Quay lại</Text>
                </TouchableOpacity>
                <Text style={st.headerTitle}>{editRoom ? 'Chỉnh sửa phòng' : 'Thêm phòng mới'}</Text>
                <View style={{ width: 70 }} />
            </View>

            <ScrollView contentContainerStyle={st.form} keyboardShouldPersistTaps="handled">

                {/* ── ẢNH PHÒNG (CLOUDINARY) ──────────────── */}
                <View style={st.section}>
                    <Text style={st.sectionTitle}>📷 Ảnh phòng ({totalImages}/5)</Text>

                    {/* Ảnh đã lưu trên Cloudinary */}
                    {savedImages.length > 0 && (
                        <>
                            <Text style={st.imgGroupLabel}>Ảnh đã lưu</Text>
                            <View style={st.imgRow}>
                                {savedImages.map((url, i) => (
                                    <View key={url + i} style={st.imgWrap}>
                                        <Image source={{ uri: url }} style={st.imgThumb} />
                                        <TouchableOpacity style={st.imgDel}
                                            onPress={() => setSavedImages(p => p.filter((_, j) => j !== i))}>
                                            <Text style={st.imgDelTxt}>✕</Text>
                                        </TouchableOpacity>
                                        <View style={st.imgBadgeSaved}>
                                            <Text style={st.imgBadgeTxt}>Cloud</Text>
                                        </View>
                                    </View>
                                ))}
                            </View>
                        </>
                    )}

                    {/* Ảnh mới chọn (chưa upload) */}
                    {localImages.length > 0 && (
                        <>
                            <Text style={st.imgGroupLabel}>Ảnh mới (chưa upload)</Text>
                            <View style={st.imgRow}>
                                {localImages.map((uri, i) => (
                                    <View key={uri + i} style={st.imgWrap}>
                                        <Image source={{ uri }} style={st.imgThumb} />
                                        <TouchableOpacity style={st.imgDel}
                                            onPress={() => setLocalImages(p => p.filter((_, j) => j !== i))}>
                                            <Text style={st.imgDelTxt}>✕</Text>
                                        </TouchableOpacity>
                                        <View style={st.imgBadgeNew}>
                                            <Text style={st.imgBadgeTxt}>Mới</Text>
                                        </View>
                                    </View>
                                ))}
                            </View>
                        </>
                    )}

                    {/* Nút chọn ảnh */}
                    {totalImages < 5 && (
                        <TouchableOpacity style={st.pickBtn} onPress={handlePickImages} disabled={uploading}>
                            <Text style={st.pickIcon}>+</Text>
                            <Text style={st.pickText}>Chọn ảnh từ thư viện</Text>
                            <Text style={st.pickSub}>Tối đa {5 - totalImages} ảnh · JPG, PNG · Upload lên Cloudinary</Text>
                        </TouchableOpacity>
                    )}

                    {/* Uploading indicator */}
                    {uploading && (
                        <View style={st.uploadingRow}>
                            <ActivityIndicator size="small" color={APP_COLORS.primary} />
                            <Text style={st.uploadingText}>Đang upload {localImages.length} ảnh lên Cloudinary...</Text>
                        </View>
                    )}
                </View>

                {/* ── THÔNG TIN CƠ BẢN ──────────────────────── */}
                <View style={st.section}>
                    <Text style={st.sectionTitle}>Thông tin cơ bản</Text>
                    <View style={st.row2}>
                        <View style={{ flex: 1 }}><Field name="roomNumber" label="Số phòng *" placeholder="101" /></View>
                        <View style={{ flex: 1 }}><Field name="floor" label="Tầng *" placeholder="1" keyboard="numeric" /></View>
                    </View>
                    <View style={st.row2}>
                        <View style={{ flex: 1 }}><Field name="area" label="Diện tích (m²) *" placeholder="20" keyboard="numeric" /></View>
                        <View style={{ flex: 1 }}><Field name="maxTenants" label="Số người tối đa *" placeholder="2" keyboard="numeric" /></View>
                    </View>
                    <Segment label="Loại phòng" value={roomType}
                        options={[{ key: 'single', label: 'Đơn' }, { key: 'double', label: 'Đôi' }, { key: 'studio', label: 'Studio' }, { key: 'apartment', label: 'Căn hộ' }]}
                        onChange={setRoomType} />
                    <Segment label="Hướng phòng" value={direction}
                        options={[{ key: 'east', label: 'Đông' }, { key: 'west', label: 'Tây' }, { key: 'north', label: 'Bắc' }, { key: 'south', label: 'Nam' }]}
                        onChange={setDirection} />
                </View>

                <View style={st.section}>
                    <Text style={st.sectionTitle}>Giá thuê & đặt cọc</Text>
                    <Field name="monthlyRent" label="Giá thuê/tháng (VNĐ) *" placeholder="2000000" keyboard="numeric" />
                    <Field name="depositAmount" label="Tiền đặt cọc (VNĐ) *" placeholder="2000000" keyboard="numeric" />
                </View>

                <View style={st.section}>
                    <Text style={st.sectionTitle}>Mã đồng hồ điện & nước</Text>
                    <View style={st.row2}>
                        <View style={{ flex: 1 }}><Field name="electricMeterCode" label="Mã ĐH điện *" placeholder="DH001" /></View>
                        <View style={{ flex: 1 }}><Field name="waterMeterCode" label="Mã ĐH nước *" placeholder="NC001" /></View>
                    </View>
                </View>

                <View style={st.section}>
                    <Text style={st.sectionTitle}>Mô tả</Text>
                    <Field name="description" label="Ghi chú thêm" placeholder="Phòng có ban công, nhà vệ sinh riêng..." multiline />
                </View>

                <TouchableOpacity
                    style={[st.saveBtn, (isSaving || uploading) && st.saveBtnOff]}
                    onPress={handleSubmit(onSubmit)}
                    disabled={isSaving || uploading}
                >
                    {isSaving
                        ? <ActivityIndicator color="#fff" />
                        : <Text style={st.saveBtnText}>{editRoom ? 'Cập nhật phòng' : 'Thêm phòng mới'}</Text>
                    }
                </TouchableOpacity>
            </ScrollView>
        </View>
    );
}

const st = StyleSheet.create({
    header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: APP_COLORS.white, paddingHorizontal: 16, paddingTop: 56, paddingBottom: 14, borderBottomWidth: 1, borderBottomColor: APP_COLORS.border },
    backBtn: { fontSize: 15, color: APP_COLORS.primary, fontFamily: FONTS.medium },
    headerTitle: { fontSize: 17, fontFamily: FONTS.bold, color: APP_COLORS.text },
    form: { padding: 16, paddingBottom: 40 },
    section: { backgroundColor: APP_COLORS.white, borderRadius: 14, padding: 16, marginBottom: 14, elevation: 2 },
    sectionTitle: { fontSize: 15, fontFamily: FONTS.bold, color: APP_COLORS.text, marginBottom: 14, borderLeftWidth: 3, borderLeftColor: APP_COLORS.primary, paddingLeft: 10 },
    row2: { flexDirection: 'row', gap: 12 },
    fieldGroup: { marginBottom: 14 },
    label: { fontSize: 13, fontFamily: FONTS.semiBold, color: APP_COLORS.text, marginBottom: 6 },
    input: { borderWidth: 1, borderColor: APP_COLORS.border, borderRadius: 9, paddingHorizontal: 12, paddingVertical: 11, fontSize: 14, color: APP_COLORS.text, backgroundColor: APP_COLORS.white },
    textarea: { height: 80, textAlignVertical: 'top' },
    inputError: { borderColor: APP_COLORS.danger },
    errorText: { fontSize: 11, color: APP_COLORS.danger, marginTop: 3 },
    segRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
    segBtn: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8, borderWidth: 1, borderColor: APP_COLORS.border, backgroundColor: APP_COLORS.white },
    segBtnActive: { backgroundColor: APP_COLORS.primary, borderColor: APP_COLORS.primary },
    segText: { fontSize: 13, color: APP_COLORS.textMuted },
    segTextActive: { color: '#fff', fontFamily: FONTS.semiBold },

    // Image
    imgGroupLabel: { fontSize: 12, color: APP_COLORS.textMuted, fontFamily: FONTS.medium, marginBottom: 6 },
    imgRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 },
    imgWrap: { position: 'relative', width: 90, height: 70 },
    imgThumb: { width: 90, height: 70, borderRadius: 8, backgroundColor: '#F3F4F6' },
    imgDel: { position: 'absolute', top: 3, right: 3, width: 20, height: 20, borderRadius: 10, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', alignItems: 'center' },
    imgDelTxt: { color: '#fff', fontSize: 10, fontFamily: FONTS.bold },
    imgBadgeSaved: { position: 'absolute', bottom: 3, left: 3, backgroundColor: '#16A34A', borderRadius: 4, paddingHorizontal: 4, paddingVertical: 1 },
    imgBadgeNew: { position: 'absolute', bottom: 3, left: 3, backgroundColor: '#F59E0B', borderRadius: 4, paddingHorizontal: 4, paddingVertical: 1 },
    imgBadgeTxt: { color: '#fff', fontSize: 9, fontFamily: FONTS.bold },

    pickBtn: { borderWidth: 1.5, borderColor: APP_COLORS.primary, borderStyle: 'dashed', borderRadius: 10, padding: 14, alignItems: 'center', gap: 4, backgroundColor: '#EFF6FF' },
    pickIcon: { fontSize: 24, color: APP_COLORS.primary },
    pickText: { fontSize: 14, fontFamily: FONTS.semiBold, color: APP_COLORS.primary },
    pickSub: { fontSize: 11, color: APP_COLORS.textMuted, textAlign: 'center' },

    uploadingRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10, backgroundColor: '#EFF6FF', borderRadius: 8, padding: 10 },
    uploadingText: { fontSize: 13, color: APP_COLORS.primary, fontFamily: FONTS.medium },

    saveBtn: { backgroundColor: APP_COLORS.primary, borderRadius: 12, paddingVertical: 16, alignItems: 'center', marginTop: 8 },
    saveBtnOff: { backgroundColor: APP_COLORS.gray },
    saveBtnText: { color: '#fff', fontSize: 17, fontFamily: FONTS.bold },
});
