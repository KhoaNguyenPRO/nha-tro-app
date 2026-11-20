import {
    ref,
    uploadBytesResumable,
    getDownloadURL,
    deleteObject,
} from 'firebase/storage';
import { storage } from '../config/firebase';

/**
 * Upload 1 ảnh lên Firebase Storage
 * @param uri        - URI cục bộ từ expo-image-picker
 * @param path       - Đường dẫn trên Storage, vd: "rooms/roomId/1.jpg"
 * @param onProgress - Callback nhận % tiến trình (0–100)
 */
export async function uploadImage(
    uri: string,
    path: string,
    onProgress?: (percent: number) => void
): Promise<string> {
    // Đọc file từ uri → blob
    const response = await fetch(uri);
    const blob = await response.blob();

    const storageRef = ref(storage, path);
    const task = uploadBytesResumable(storageRef, blob);

    return new Promise((resolve, reject) => {
        task.on(
            'state_changed',
            (snapshot) => {
                const pct = Math.round(
                    (snapshot.bytesTransferred / snapshot.totalBytes) * 100
                );
                onProgress?.(pct);
            },
            (error) => reject(error),
            async () => {
                const url = await getDownloadURL(task.snapshot.ref);
                resolve(url);
            }
        );
    });
}

/**
 * Upload nhiều ảnh cùng lúc (dùng cho phòng: 2-3 ảnh)
 */
export async function uploadMultipleImages(
    uris: string[],
    basePath: string,
    onProgress?: (index: number, percent: number) => void
): Promise<string[]> {
    const urls: string[] = [];
    for (let i = 0; i < uris.length; i++) {
        const uri = uris[i];
        // Nếu đã là URL Firebase thì giữ nguyên, không upload lại
        if (uri.startsWith('https://firebasestorage')) {
            urls.push(uri);
            continue;
        }
        const ext = uri.split('.').pop() || 'jpg';
        const path = `${basePath}/${Date.now()}_${i}.${ext}`;
        const url = await uploadImage(uri, path, (pct) => onProgress?.(i, pct));
        urls.push(url);
    }
    return urls;
}

/**
 * Xóa ảnh khỏi Storage theo URL
 */
export async function deleteImage(url: string): Promise<void> {
    try {
        const imageRef = ref(storage, url);
        await deleteObject(imageRef);
    } catch {
        // Bỏ qua nếu file không tồn tại
    }
}