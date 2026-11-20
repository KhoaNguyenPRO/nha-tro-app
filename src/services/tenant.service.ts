// src/services/tenant.service.ts
// FIX: Bỏ orderBy → sort client-side

import {
    collection, doc, getDoc, getDocs,
    query, where, onSnapshot,
    serverTimestamp, Unsubscribe, limit,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { COLLECTIONS } from '../config/constants';
import { Tenant, Room, Contract, Invoice, Notification as AppNoti } from '../types';

export async function getTenantByUserId(userId: string): Promise<Tenant | null> {
    const q = query(
        collection(db, COLLECTIONS.TENANTS),
        where('userId', '==', userId),
        where('status', '==', 'active')
    );
    const snap = await getDocs(q);
    if (snap.empty) return null;
    return { tenantId: snap.docs[0].id, ...snap.docs[0].data() } as Tenant;
}

export function subscribeMyRoom(
    roomId: string,
    callback: (room: Room | null) => void
): Unsubscribe {
    return onSnapshot(
        doc(db, COLLECTIONS.ROOMS, roomId),
        (snap) => { callback(snap.exists() ? { roomId: snap.id, ...snap.data() } as Room : null); },
        (err) => { console.error('subscribeMyRoom:', err.message); callback(null); }
    );
}

// FIX: Bỏ orderBy('createdAt') → sort client-side
export function subscribeRecentInvoices(
    tenantId: string,
    callback: (invoices: Invoice[]) => void,
    maxItems = 5
): Unsubscribe {
    const q = query(
        collection(db, COLLECTIONS.INVOICES),
        where('tenantId', '==', tenantId),
        limit(maxItems * 2) // lấy dư để sort
    );
    return onSnapshot(
        q,
        (snap) => {
            const data = snap.docs
                .map((d) => ({ invoiceId: d.id, ...d.data() } as Invoice))
                .sort((a, b) => {
                    const tA = (a as any).createdAt?.toMillis?.() ?? 0;
                    const tB = (b as any).createdAt?.toMillis?.() ?? 0;
                    return tB - tA;
                })
                .slice(0, maxItems);
            callback(data);
        },
        (err) => { console.error('subscribeRecentInvoices:', err.message); callback([]); }
    );
}

// FIX: Bỏ orderBy('createdAt') → sort client-side
export function subscribeMyNotifications(
    userId: string,
    callback: (notis: AppNoti[]) => void
): Unsubscribe {
    const q = query(
        collection(db, COLLECTIONS.NOTIFICATIONS),
        where('userId', '==', userId),
        limit(20)
    );
    return onSnapshot(
        q,
        (snap) => {
            const data = snap.docs
                .map((d) => ({ notiId: d.id, ...d.data() } as AppNoti))
                .sort((a, b) => {
                    const tA = (a as any).createdAt?.toMillis?.() ?? 0;
                    const tB = (b as any).createdAt?.toMillis?.() ?? 0;
                    return tB - tA;
                });
            callback(data);
        },
        (err) => { console.error('subscribeMyNotifications:', err.message); callback([]); }
    );
}