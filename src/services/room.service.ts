import {
    collection, doc, addDoc, updateDoc, deleteDoc,
    getDoc, getDocs, query, where, onSnapshot,
    serverTimestamp, Unsubscribe,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { COLLECTIONS } from '../config/constants';
import { Room } from '../types';
import { uploadMultipleImages, deleteImage } from './storage.service';

export function subscribeRooms(
    buildingId: string,
    callback: (rooms: Room[]) => void
): Unsubscribe {
    const q = query(
        collection(db, COLLECTIONS.ROOMS),
        where('buildingId', '==', buildingId)
    );
    return onSnapshot(q, (snap) => {
        const rooms = snap.docs
            .map((d) => ({ roomId: d.id, ...d.data() } as Room))
            .sort((a, b) => {
                const nA = a.roomNumber ?? '';
                const nB = b.roomNumber ?? '';
                return nA.localeCompare(nB, 'vi', { numeric: true });
            });
        callback(rooms);
    }, (error) => {
        console.error('subscribeRooms error:', error.message);
        callback([]);
    });
}

export function subscribeAllRooms(
    callback: (rooms: Room[]) => void
): Unsubscribe {
    const q = query(collection(db, COLLECTIONS.ROOMS));
    return onSnapshot(q, (snap) => {
        const rooms = snap.docs
            .map((d) => ({ roomId: d.id, ...d.data() } as Room))
            .sort((a, b) => {
                const tA = (a as any).createdAt?.toMillis?.() ?? 0;
                const tB = (b as any).createdAt?.toMillis?.() ?? 0;
                return tB - tA;
            });
        callback(rooms);
    }, (error) => {
        console.error('subscribeAllRooms error:', error.message);
        callback([]);
    });
}

export async function getRoomById(roomId: string): Promise<Room | null> {
    const snap = await getDoc(doc(db, COLLECTIONS.ROOMS, roomId));
    if (!snap.exists()) return null;
    return { roomId: snap.id, ...snap.data() } as Room;
}

// FIX: Nếu imageUris rỗng → dùng data.images (Cloudinary URLs đã upload sẵn)
export async function createRoom(
    data: Omit<Room, 'roomId' | 'createdAt' | 'updatedAt'>,
    imageUris: string[],
    onProgress?: (i: number, pct: number) => void
): Promise<string> {
    // Ảnh ban đầu: dùng URL đã có trong data.images (từ Cloudinary)
    const initialImages: string[] = (data as any).images ?? [];

    const docRef = await addDoc(collection(db, COLLECTIONS.ROOMS), {
        ...data,
        images: initialImages,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
    });

    // Nếu có imageUris → upload thêm lên Firebase Storage
    if (imageUris.length > 0) {
        try {
            const uploaded = await uploadMultipleImages(
                imageUris,
                `rooms/${docRef.id}`,
                onProgress
            );
            await updateDoc(docRef, {
                images: [...initialImages, ...uploaded],
                updatedAt: serverTimestamp(),
            });
        } catch (err) {
            console.warn('Upload Firebase Storage thất bại, giữ ảnh Cloudinary:', err);
        }
    }

    return docRef.id;
}

// FIX: Nếu newImageUris rỗng → dùng data.images (Cloudinary URLs)
export async function updateRoom(
    roomId: string,
    data: Partial<Room>,
    newImageUris: string[],
    oldImageUrls: string[],
    onProgress?: (i: number, pct: number) => void
): Promise<void> {
    // Ảnh cuối cùng: lấy từ data.images nếu có (đã gộp saved + new Cloudinary)
    let finalImages: string[] = (data as any).images ?? oldImageUrls;

    // Nếu có URI mới → upload thêm lên Firebase Storage
    if (newImageUris.length > 0) {
        try {
            const uploaded = await uploadMultipleImages(
                newImageUris,
                `rooms/${roomId}`,
                onProgress
            );
            finalImages = [...finalImages, ...uploaded];
        } catch (err) {
            console.warn('Upload Firebase Storage thất bại:', err);
        }
    }

    await updateDoc(doc(db, COLLECTIONS.ROOMS, roomId), {
        ...data,
        images: finalImages,
        updatedAt: serverTimestamp(),
    });
}

export async function updateRoomStatus(
    roomId: string,
    status: Room['status']
): Promise<void> {
    await updateDoc(doc(db, COLLECTIONS.ROOMS, roomId), {
        status,
        updatedAt: serverTimestamp(),
    });
}

export async function deleteRoom(room: Room): Promise<void> {
    try {
        await Promise.all(room.images.map(deleteImage));
    } catch (err) {
        console.warn('Xóa ảnh thất bại:', err);
    }
    await deleteDoc(doc(db, COLLECTIONS.ROOMS, room.roomId));
}