// src/services/service.service.ts

import {
    collection, doc, addDoc, updateDoc, deleteDoc,
    query, where, onSnapshot, serverTimestamp, Unsubscribe,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { COLLECTIONS } from '../config/constants';
import { Service, RoomService } from '../types';

// FIX: Bỏ orderBy('name') → không cần Firestore index
// Sort client-side trong callback
export function subscribeServices(
    buildingId: string,
    callback: (services: Service[]) => void
): Unsubscribe {
    const q = query(
        collection(db, COLLECTIONS.SERVICES),
        where('buildingId', '==', buildingId)
        // ← orderBy('name') đã xóa
    );
    return onSnapshot(
        q,
        (snap) => {
            const services = snap.docs
                .map((d) => ({ serviceId: d.id, ...d.data() } as Service))
                // Sort client-side thay cho orderBy Firestore
                .sort((a, b) => (a.name ?? '').localeCompare(b.name ?? '', 'vi'));
            callback(services);
        },
        (error) => {
            console.error('subscribeServices error:', error.message);
            callback([]);
        }
    );
}

// Tạo dịch vụ mới
export async function createService(
    data: Omit<Service, 'serviceId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
    const ref = await addDoc(collection(db, COLLECTIONS.SERVICES), {
        ...data,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
    });
    return ref.id;
}

// Cập nhật dịch vụ
export async function updateService(
    serviceId: string,
    data: Partial<Service>
): Promise<void> {
    await updateDoc(doc(db, COLLECTIONS.SERVICES, serviceId), {
        ...data,
        updatedAt: serverTimestamp(),
    });
}

// Xóa dịch vụ
export async function deleteService(serviceId: string): Promise<void> {
    await deleteDoc(doc(db, COLLECTIONS.SERVICES, serviceId));
}

// Lắng nghe dịch vụ đã gán cho 1 phòng
export function subscribeRoomServices(
    roomId: string,
    callback: (rs: RoomService[]) => void
): Unsubscribe {
    const q = query(
        collection(db, COLLECTIONS.ROOM_SERVICES),
        where('roomId', '==', roomId),
        where('isActive', '==', true)
    );
    return onSnapshot(
        q,
        (snap) => {
            callback(snap.docs.map((d) => ({ rsId: d.id, ...d.data() } as RoomService)));
        },
        (error) => {
            console.error('subscribeRoomServices error:', error.message);
            callback([]);
        }
    );
}

// Gán dịch vụ vào phòng
export async function assignServiceToRoom(
    roomId: string,
    serviceId: string,
    buildingId: string,
    addedBy: string,
    customPrice?: number
): Promise<void> {
    await addDoc(collection(db, COLLECTIONS.ROOM_SERVICES), {
        roomId, serviceId, buildingId,
        startDate: serverTimestamp(),
        endDate: null,
        customPrice: customPrice ?? null,
        isActive: true,
        addedBy,
        note: '',
        createdAt: serverTimestamp(),
    });
}

// Hủy gán dịch vụ khỏi phòng
export async function removeServiceFromRoom(rsId: string): Promise<void> {
    await updateDoc(doc(db, COLLECTIONS.ROOM_SERVICES, rsId), {
        isActive: false,
        endDate: serverTimestamp(),
    });
}