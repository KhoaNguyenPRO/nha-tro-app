// src/services/contract.service.ts
// FIX: Hỗ trợ Cloudinary URL + terminateContract không crash khi room không tồn tại

import {
    collection, doc, addDoc, updateDoc, getDoc,
    getDocs, query, where, onSnapshot,
    serverTimestamp, Timestamp, Unsubscribe,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { COLLECTIONS } from '../config/constants';
import { Contract } from '../types';
import { uploadImage } from './storage.service';

export function generateContractCode(): string {
    const year = new Date().getFullYear();
    const random = Math.floor(Math.random() * 9000) + 1000;
    return `HD${year}-${random}`;
}

export function subscribeContracts(
    buildingId: string,
    callback: (contracts: Contract[]) => void
): Unsubscribe {
    const q = query(
        collection(db, COLLECTIONS.CONTRACTS),
        where('buildingId', '==', buildingId)
    );
    return onSnapshot(q, (snap) => {
        const data = snap.docs
            .map((d) => ({ contractId: d.id, ...d.data() } as Contract))
            .sort((a, b) => {
                const tA = (a as any).createdAt?.toMillis?.() ?? 0;
                const tB = (b as any).createdAt?.toMillis?.() ?? 0;
                return tB - tA;
            });
        callback(data);
    }, (error) => {
        console.error('subscribeContracts error:', error.message);
        callback([]);
    });
}

export async function getActiveContractByRoom(
    roomId: string
): Promise<Contract | null> {
    const q = query(
        collection(db, COLLECTIONS.CONTRACTS),
        where('roomId', '==', roomId),
        where('status', '==', 'active')
    );
    const snap = await getDocs(q);
    if (snap.empty) return null;
    return { contractId: snap.docs[0].id, ...snap.docs[0].data() } as Contract;
}

export function subscribeMyContract(
    tenantUid: string,
    callback: (contract: Contract | null) => void
): Unsubscribe {
    const q = query(
        collection(db, COLLECTIONS.CONTRACTS),
        where('tenantId', '==', tenantUid),
        where('status', '==', 'active')
    );
    return onSnapshot(q, (snap) => {
        callback(
            snap.empty
                ? null
                : { contractId: snap.docs[0].id, ...snap.docs[0].data() } as Contract
        );
    }, (error) => {
        console.error('subscribeMyContract error:', error.message);
        callback(null);
    });
}

export interface CreateContractParams {
    contractData: Omit<
        Contract,
        | 'contractId' | 'cccdFrontUrl' | 'cccdBackUrl'
        | 'contractImageUrl' | 'createdAt' | 'updatedAt'
    >;
    cccdFrontUri: string;
    cccdBackUri: string;
    contractImageUri?: string;
    onProgress?: (step: string, percent: number) => void;
}

// Nếu URI đã là Cloudinary URL (https://) → dùng trực tiếp, không upload lại
async function resolveImageUrl(
    uri: string,
    storagePath: string,
    onProgress?: (pct: number) => void
): Promise<string> {
    if (!uri) return '';
    if (uri.startsWith('https://')) return uri;
    try {
        return await uploadImage(uri, storagePath, onProgress);
    } catch (err) {
        console.warn('Upload Storage thất bại:', err);
        return '';
    }
}

export async function createContract(params: CreateContractParams): Promise<string> {
    const { contractData, cccdFrontUri, cccdBackUri, contractImageUri, onProgress } = params;

    const existing = await getActiveContractByRoom(contractData.roomId);
    if (existing) {
        throw new Error(
            `Phòng này đã có hợp đồng (${existing.contractCode}). Hãy chấm dứt HĐ cũ trước.`
        );
    }

    const docRef = await addDoc(collection(db, COLLECTIONS.CONTRACTS), {
        ...contractData,
        cccdFrontUrl: '',
        cccdBackUrl: '',
        contractImageUrl: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
    });

    const id = docRef.id;
    const updates: any = {};

    onProgress?.('CCCD mặt trước', 0);
    const frontUrl = await resolveImageUrl(
        cccdFrontUri,
        `contracts/${id}/cccd_front.jpg`,
        (pct) => onProgress?.('CCCD mặt trước', pct)
    );
    if (frontUrl) updates.cccdFrontUrl = frontUrl;

    onProgress?.('CCCD mặt sau', 0);
    const backUrl = await resolveImageUrl(
        cccdBackUri,
        `contracts/${id}/cccd_back.jpg`,
        (pct) => onProgress?.('CCCD mặt sau', pct)
    );
    if (backUrl) updates.cccdBackUrl = backUrl;

    if (contractImageUri) {
        onProgress?.('Ảnh hợp đồng', 0);
        const contractUrl = await resolveImageUrl(
            contractImageUri,
            `contracts/${id}/contract_signed.jpg`,
            (pct) => onProgress?.('Ảnh hợp đồng', pct)
        );
        if (contractUrl) updates.contractImageUrl = contractUrl;
    }

    if (Object.keys(updates).length > 0) {
        await updateDoc(docRef, { ...updates, updatedAt: serverTimestamp() });
    }

    // Cập nhật trạng thái phòng → rented
    try {
        await updateDoc(doc(db, COLLECTIONS.ROOMS, contractData.roomId), {
            status: 'rented', currentTenants: 1, updatedAt: serverTimestamp(),
        });
    } catch (e) {
        console.warn('Không cập nhật được room status:', e);
    }

    return id;
}

// FIX: Bọc từng bước trong try/catch riêng → không crash nếu room không tồn tại
export async function terminateContract(
    contractId: string, roomId: string, reason: string
): Promise<void> {
    // 1. Hủy hợp đồng — bước bắt buộc
    await updateDoc(doc(db, COLLECTIONS.CONTRACTS, contractId), {
        status: 'terminated',
        terminationReason: reason,
        terminationDate: serverTimestamp(),
        updatedAt: serverTimestamp(),
    });

    // 2. Cập nhật phòng → available — bỏ qua nếu document không tồn tại
    try {
        await updateDoc(doc(db, COLLECTIONS.ROOMS, roomId), {
            status: 'available', currentTenants: 0, updatedAt: serverTimestamp(),
        });
    } catch (e) {
        console.warn('Không tìm thấy document phòng, bỏ qua:', e);
    }

    // 3. Cập nhật tenant → moved_out — bỏ qua nếu lỗi
    try {
        const tSnap = await getDocs(query(
            collection(db, COLLECTIONS.TENANTS),
            where('roomId', '==', roomId),
            where('status', '==', 'active')
        ));
        await Promise.all(tSnap.docs.map(d =>
            updateDoc(doc(db, COLLECTIONS.TENANTS, d.id), {
                status: 'moved_out',
                moveOutDate: serverTimestamp(),
                updatedAt: serverTimestamp(),
            })
        ));
    } catch (e) {
        console.warn('Cập nhật tenant thất bại:', e);
    }
}

export async function renewContract(
    contractId: string, newEndDate: Date, newMonthlyRent?: number
): Promise<void> {
    const updates: any = {
        status: 'active',
        endDate: Timestamp.fromDate(newEndDate),
        updatedAt: serverTimestamp(),
    };
    if (newMonthlyRent) updates.monthlyRent = newMonthlyRent;
    await updateDoc(doc(db, COLLECTIONS.CONTRACTS, contractId), updates);
}