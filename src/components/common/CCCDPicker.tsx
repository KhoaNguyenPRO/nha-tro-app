// src/components/common/CCCDPicker.tsx

import React from 'react';
import {
    View, Text, Image, TouchableOpacity,
    StyleSheet, Alert,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { APP_COLORS, FONTS } from '../../config/constants';

interface Props {
    label: string;
    hint: string;
    value: string;
    onChange: (uri: string) => void;
    required?: boolean;
}

export default function CCCDPicker({ label, hint, value, onChange, required = false }: Props) {
    const pick = async (fromCamera: boolean) => {
        const perm = fromCamera
            ? await ImagePicker.requestCameraPermissionsAsync()
            : await ImagePicker.requestMediaLibraryPermissionsAsync();

        if (perm.status !== 'granted') {
            Alert.alert('Cần quyền truy cập', 'Vào Cài đặt → Cho phép truy cập.');
            return;
        }

        const result = fromCamera
            ? await ImagePicker.launchCameraAsync({ quality: 0.9, allowsEditing: true, aspect: [85, 54] })
            : await ImagePicker.launchImageLibraryAsync({ quality: 0.9, allowsEditing: true, aspect: [85, 54] });

        if (!result.canceled) onChange(result.assets[0].uri);
    };

    const showOptions = () => {
        Alert.alert(`Chọn ảnh — ${label}`, '', [
            { text: '📸 Chụp ảnh', onPress: () => pick(true) },
            { text: '🖼️ Chọn từ thư viện', onPress: () => pick(false) },
            ...(value ? [{ text: '🗑️ Xóa ảnh', style: 'destructive' as const, onPress: () => onChange('') }] : []),
            { text: 'Hủy', style: 'cancel' },
        ]);
    };

    return (
        <TouchableOpacity
            style={[styles.box, value && styles.boxFilled]}
            onPress={showOptions}
            activeOpacity={0.8}
        >
            {value ? (
                <>
                    <Image source={{ uri: value }} style={styles.image} resizeMode="cover" />
                    <View style={styles.overlay}>
                        <Text style={styles.overlayText}>Nhấn để đổi ảnh</Text>
                    </View>
                </>
            ) : (
                <View style={styles.placeholder}>
                    <Text style={styles.placeholderIcon}>🪪</Text>
                    <View style={styles.labelRow}>
                        <Text style={styles.placeholderLabel}>{label}</Text>
                        {required && <Text style={{ color: APP_COLORS.danger, fontFamily: FONTS.bold }}> *</Text>}
                    </View>
                    <Text style={styles.hint}>{hint}</Text>
                    <View style={styles.addChip}>
                        <Text style={styles.addChipText}>+ Chụp / Chọn ảnh</Text>
                    </View>
                </View>
            )}
        </TouchableOpacity>
    );
}

const styles = StyleSheet.create({
    box: {
        borderWidth: 2, borderColor: '#D1D5DB',
        borderStyle: 'dashed', borderRadius: 10,
        height: 140, overflow: 'hidden',
        backgroundColor: '#F9FAFB',
        justifyContent: 'center', alignItems: 'center',
    },
    boxFilled: { borderStyle: 'solid', borderColor: APP_COLORS.success },
    image: { width: '100%', height: '100%' },
    overlay: {
        position: 'absolute', bottom: 0, left: 0, right: 0,
        backgroundColor: 'rgba(0,0,0,0.5)',
        paddingVertical: 6, alignItems: 'center',
    },
    overlayText: { color: '#fff', fontSize: 12 },
    placeholder: { alignItems: 'center', gap: 4, padding: 12 },
    placeholderIcon: { fontSize: 32 },
    labelRow: { flexDirection: 'row', alignItems: 'center' },
    placeholderLabel: { fontSize: 13, fontFamily: FONTS.semiBold, color: APP_COLORS.text },
    hint: {
        fontSize: 11, color: APP_COLORS.textMuted,
        textAlign: 'center', lineHeight: 16,
    },
    addChip: {
        backgroundColor: APP_COLORS.primaryLight,
        borderRadius: 16, paddingHorizontal: 14, paddingVertical: 6,
        marginTop: 4, borderWidth: 1, borderColor: APP_COLORS.primary,
    },
    addChipText: { fontSize: 12, color: APP_COLORS.primary, fontFamily: FONTS.semiBold },
});
