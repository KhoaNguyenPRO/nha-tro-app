// src/services/cloudinary.service.ts
// Upload ảnh lên Cloudinary

import * as ImagePicker from 'expo-image-picker';

const CLOUD_NAME = 'dvmqwmgem';
const UPLOAD_PRESET = 'Appnhatro';
const UPLOAD_URL = `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/image/upload`;

// ── Upload 1 ảnh từ URI ───────────────────────────────────
export async function uploadImageToCloudinary(
    imageUri: string,
    folder = 'khome'
): Promise<string> {
    const formData = new FormData();
    formData.append('file', {
        uri: imageUri,
        type: 'image/jpeg',
        name: `${Date.now()}.jpg`,
    } as any);
    formData.append('upload_preset', UPLOAD_PRESET);
    formData.append('folder', folder);

    const res = await fetch(UPLOAD_URL, {
        method: 'POST',
        body: formData,
    });

    const data = await res.json();
    if (data.error) throw new Error(data.error.message ?? 'Upload thất bại');
    return data.secure_url as string;
}

// ── Upload nhiều ảnh ─────────────────────────────────────
export async function uploadMultipleImages(
    uris: string[],
    folder = 'khome'
): Promise<string[]> {
    const results = await Promise.all(
        uris.map(uri => uploadImageToCloudinary(uri, folder))
    );
    return results;
}

// ── Mở picker chọn 1 ảnh ─────────────────────────────────
export async function pickSingleImage(): Promise<string | null> {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
        throw new Error('Cần cấp quyền truy cập thư viện ảnh');
    }

    const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        quality: 0.8,
        aspect: [4, 3],
    });

    if (result.canceled || !result.assets[0]) return null;
    return result.assets[0].uri;
}

// ── Mở picker chọn nhiều ảnh (tối đa 5) ─────────────────
export async function pickMultipleImages(max = 5): Promise<string[]> {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
        throw new Error('Cần cấp quyền truy cập thư viện ảnh');
    }

    const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsMultipleSelection: true,
        selectionLimit: max,
        quality: 0.8,
    });

    if (result.canceled) return [];
    return result.assets.map(a => a.uri);
}

// ── Chụp ảnh bằng camera ─────────────────────────────────
export async function takePhoto(): Promise<string | null> {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
        throw new Error('Cần cấp quyền truy cập camera');
    }

    const result = await ImagePicker.launchCameraAsync({
        allowsEditing: true,
        quality: 0.8,
        aspect: [4, 3],
    });

    if (result.canceled || !result.assets[0]) return null;
    return result.assets[0].uri;
}