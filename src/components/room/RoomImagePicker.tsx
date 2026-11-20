// src/components/room/RoomImagePicker.tsx
// Upload 2-3 ảnh phòng — chụp mới hoặc chọn từ thư viện

import React from 'react';
import {
    View, Text, Image, TouchableOpacity,
    StyleSheet, Alert, ScrollView,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { APP_COLORS, FONTS } from '../../config/constants';

interface Props {
    images: string[];
    onChange: (imgs: string[]) => void;
    maxImages?: number;
}

export default function RoomImagePicker({
    images, onChange, maxImages = 3,
}: Props) {

    const pickFromLibrary = async () => {
        if (images.length >= maxImages) {
            Alert.alert('Đã đủ ảnh', `Tối đa ${maxImages} ảnh. Xóa ảnh cũ để thêm mới.`);
            return;
        }
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (perm.status !== 'granted') {
            Alert.alert('Cần quyền', 'Cho phép truy cập thư viện ảnh trong Cài đặt.');
            return;
        }
        const result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ImagePicker.MediaTypeOptions.Images,
            allowsMultipleSelection: true,
            selectionLimit: maxImages - images.length,
            quality: 0.8,
        });
        if (!result.canceled) {
            onChange([...images, ...result.assets.map((a) => a.uri)].slice(0, maxImages));
        }
    };

    const openCamera = async () => {
        if (images.length >= maxImages) {
            Alert.alert('Đã đủ ảnh', `Tối đa ${maxImages} ảnh.`);
            return;
        }
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (perm.status !== 'granted') {
            Alert.alert('Cần quyền camera', 'Cho phép dùng camera trong Cài đặt.');
            return;
        }
        const result = await ImagePicker.launchCameraAsync({ quality: 0.8 });
        if (!result.canceled) {
            onChange([...images, result.assets[0].uri].slice(0, maxImages));
        }
    };

    const showOptions = () => {
        Alert.alert(
            'Thêm ảnh phòng',
            `Đã chọn ${images.length}/${maxImages} ảnh`,
            [
                { text: '📸 Chụp ảnh mới', onPress: openCamera },
                { text: '🖼️ Chọn từ thư viện', onPress: pickFromLibrary },
                { text: 'Hủy', style: 'cancel' },
            ]
        );
    };

    const removeImage = (index: number) => {
        Alert.alert('Xóa ảnh', `Xóa ảnh ${index + 1}?`, [
            { text: 'Hủy', style: 'cancel' },
            {
                text: 'Xóa', style: 'destructive',
                onPress: () => onChange(images.filter((_, i) => i !== index))
            },
        ]);
    };

    return (
        <View>
            {/* Label row */}
            <View style={styles.labelRow}>
                <Text style={styles.label}>
                    Ảnh phòng ({images.length}/{maxImages})
                </Text>
                <Text style={styles.hint}>Ảnh đầu = ảnh bìa</Text>
            </View>

            {/* Hàng ảnh cuộn ngang */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View style={styles.row}>

                    {/* Ảnh đã chọn */}
                    {images.map((uri, index) => (
                        <View key={`${uri}-${index}`} style={styles.imgWrapper}>
                            <Image source={{ uri }} style={styles.img} resizeMode="cover" />

                            {/* Badge ảnh bìa */}
                            {index === 0 && (
                                <View style={styles.coverBadge}>
                                    <Text style={styles.coverBadgeText}>Ảnh bìa</Text>
                                </View>
                            )}

                            {/* Nút xóa */}
                            <TouchableOpacity
                                style={styles.removeBtn}
                                onPress={() => removeImage(index)}
                                hitSlop={{ top: 6, right: 6, bottom: 6, left: 6 }}
                            >
                                <Text style={styles.removeBtnText}>✕</Text>
                            </TouchableOpacity>
                        </View>
                    ))}

                    {/* Nút thêm ảnh */}
                    {images.length < maxImages && (
                        <TouchableOpacity style={styles.addBtn} onPress={showOptions} activeOpacity={0.7}>
                            <Text style={styles.addIcon}>+</Text>
                            <Text style={styles.addLabel}>Thêm ảnh</Text>
                            <Text style={styles.addHint}>Còn {maxImages - images.length}</Text>
                        </TouchableOpacity>
                    )}

                </View>
            </ScrollView>
        </View>
    );
}

const SIZE = 115;

const styles = StyleSheet.create({
    labelRow: {
        flexDirection: 'row', justifyContent: 'space-between',
        alignItems: 'center', marginBottom: 10,
    },
    label: { fontSize: 14, fontFamily: FONTS.semiBold, color: APP_COLORS.text },
    hint: { fontSize: 11, color: APP_COLORS.textMuted },
    row: { flexDirection: 'row', gap: 10, paddingRight: 4 },
    imgWrapper: { width: SIZE, height: SIZE, position: 'relative' },
    img: {
        width: SIZE, height: SIZE, borderRadius: 10,
        backgroundColor: '#F3F4F6',
    },
    coverBadge: {
        position: 'absolute', bottom: 6, left: 6,
        backgroundColor: 'rgba(37,99,235,0.85)',
        borderRadius: 4, paddingHorizontal: 7, paddingVertical: 2,
    },
    coverBadgeText: { fontSize: 10, color: '#fff', fontFamily: FONTS.semiBold },
    removeBtn: {
        position: 'absolute', top: -8, right: -8,
        width: 24, height: 24, borderRadius: 12,
        backgroundColor: APP_COLORS.danger,
        justifyContent: 'center', alignItems: 'center',
        elevation: 3,
    },
    removeBtnText: { color: '#fff', fontSize: 11, fontFamily: FONTS.bold },
    addBtn: {
        width: SIZE, height: SIZE, borderRadius: 10,
        borderWidth: 2, borderColor: APP_COLORS.primary,
        borderStyle: 'dashed',
        backgroundColor: APP_COLORS.primaryLight,
        justifyContent: 'center', alignItems: 'center', gap: 2,
    },
    addIcon: { fontSize: 28, color: APP_COLORS.primary, lineHeight: 32 },
    addLabel: { fontSize: 13, color: APP_COLORS.primary, fontFamily: FONTS.semiBold },
    addHint: { fontSize: 10, color: APP_COLORS.primary, opacity: 0.7 },
});
