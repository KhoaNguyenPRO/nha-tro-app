// src/hooks/useRealtime.ts
// FIX: Bỏ tất cả orderBy → sort client-side, không cần Firestore index

import { useEffect, useState, useRef } from 'react';
import {
    collection, doc,
    query, where, limit,
    onSnapshot, Query, DocumentReference,
} from 'firebase/firestore';

import { db } from '../config/firebase';
import { COLLECTIONS } from '../config/constants';
import { useAppDispatch, useAppSelector } from '../store';
import { setRooms } from '../store/slices/roomSlice';
import { setInvoices } from '../store/slices/invoiceSlice';
import {
    Room, Invoice, Contract, Incident,
    Notification, RoomService, Service,
} from '../types';

// ─── HOOK 1: useRooms ─────────────────────────────────────
export function useRooms(buildingId?: string) {
    const dispatch = useAppDispatch();
    const { rooms, filter, searchQuery, isLoading } = useAppSelector((s) => s.rooms);

    useEffect(() => {
        const constraints: any[] = [];
        if (buildingId) constraints.push(where('buildingId', '==', buildingId));

        // FIX: Bỏ orderBy('roomNumber') → sort client-side
        const q = query(collection(db, COLLECTIONS.ROOMS), ...constraints);

        const unsub = onSnapshot(q, (snap) => {
            const data = snap.docs
                .map((d) => ({ roomId: d.id, ...d.data() } as Room))
                .sort((a, b) => a.roomNumber.localeCompare(b.roomNumber, 'vi', { numeric: true }));
            dispatch(setRooms(data));
        }, (err) => console.error('useRooms error:', err.message));

        return () => unsub();
    }, [buildingId]);

    const filteredRooms = rooms.filter((room) => {
        const matchFilter = filter === 'all' || room.status === filter;
        const matchSearch = !searchQuery || room.roomNumber.toLowerCase().includes(searchQuery.toLowerCase());
        return matchFilter && matchSearch;
    });

    const stats = {
        total: rooms.length,
        available: rooms.filter((r) => r.status === 'available').length,
        rented: rooms.filter((r) => r.status === 'rented').length,
        maintenance: rooms.filter((r) => r.status === 'maintenance').length,
        reserved: rooms.filter((r) => r.status === 'reserved').length,
        occupancyRate: rooms.length
            ? Math.round((rooms.filter((r) => r.status === 'rented').length / rooms.length) * 100)
            : 0,
    };

    return { rooms, filteredRooms, stats, isLoading };
}

// ─── HOOK 2: useRoom ──────────────────────────────────────
export function useRoom(roomId: string | null) {
    const [room, setRoom] = useState<Room | null>(null);
    const [isLoading, setLoading] = useState(true);

    useEffect(() => {
        if (!roomId) { setLoading(false); return; }
        const unsub = onSnapshot(
            doc(db, COLLECTIONS.ROOMS, roomId),
            (snap) => {
                setRoom(snap.exists() ? { roomId: snap.id, ...snap.data() } as Room : null);
                setLoading(false);
            }
        );
        return () => unsub();
    }, [roomId]);

    return { room, isLoading };
}

// ─── HOOK 3: useInvoices ──────────────────────────────────
export function useInvoices(buildingId: string, month: string) {
    const dispatch = useAppDispatch();
    const { invoices, filterStatus, searchQuery, isLoading, summary } = useAppSelector((s) => s.invoices);

    useEffect(() => {
        if (!buildingId || !month) return;

        // FIX: Bỏ orderBy('createdAt') → sort client-side
        const q = query(
            collection(db, COLLECTIONS.INVOICES),
            where('buildingId', '==', buildingId),
            where('month', '==', month)
        );

        const unsub = onSnapshot(q, (snap) => {
            const data = snap.docs
                .map((d) => ({ invoiceId: d.id, ...d.data() } as Invoice))
                .sort((a, b) => {
                    const tA = (a as any).createdAt?.toMillis?.() ?? 0;
                    const tB = (b as any).createdAt?.toMillis?.() ?? 0;
                    return tB - tA;
                });
            dispatch(setInvoices(data));
        }, (err) => console.error('useInvoices error:', err.message));

        return () => unsub();
    }, [buildingId, month]);

    const filteredInvoices = invoices.filter((inv) => {
        const matchStatus = filterStatus === 'all' || inv.status === filterStatus;
        const q = searchQuery.toLowerCase();
        const matchSearch = !q || inv.invoiceCode.toLowerCase().includes(q) || inv.month.includes(q);
        return matchStatus && matchSearch;
    });

    return { invoices, filteredInvoices, summary, isLoading };
}

// ─── HOOK 4: useMyInvoices (tenant) ──────────────────────
export function useMyInvoices(tenantId: string | null) {
    const [invoices, setInvoices] = useState<Invoice[]>([]);
    const [isLoading, setLoading] = useState(true);

    useEffect(() => {
        if (!tenantId) { setLoading(false); return; }

        // FIX: Bỏ orderBy('createdAt') → sort client-side
        const q = query(
            collection(db, COLLECTIONS.INVOICES),
            where('tenantId', '==', tenantId),
            limit(24)
        );

        const unsub = onSnapshot(q, (snap) => {
            const data = snap.docs
                .map((d) => ({ invoiceId: d.id, ...d.data() } as Invoice))
                .sort((a, b) => {
                    const tA = (a as any).createdAt?.toMillis?.() ?? 0;
                    const tB = (b as any).createdAt?.toMillis?.() ?? 0;
                    return tB - tA;
                });
            setInvoices(data);
            setLoading(false);
        }, (err) => { console.error('useMyInvoices:', err.message); setLoading(false); });

        return () => unsub();
    }, [tenantId]);

    const unpaidInvoices = invoices.filter((inv) => inv.status === 'unpaid' || inv.status === 'overdue');
    const totalOwed = unpaidInvoices.reduce((sum, inv) => sum + inv.remainingAmount, 0);

    return { invoices, unpaidInvoices, totalOwed, isLoading, latestInvoice: invoices[0] ?? null };
}

// ─── HOOK 5: useMyContract (tenant) ──────────────────────
export function useMyContract(tenantId: string | null) {
    const [contract, setContract] = useState<Contract | null>(null);
    const [isLoading, setLoading] = useState(true);

    useEffect(() => {
        if (!tenantId) { setLoading(false); return; }

        const q = query(
            collection(db, COLLECTIONS.CONTRACTS),
            where('tenantId', '==', tenantId),
            where('status', '==', 'active')
        );

        const unsub = onSnapshot(q, (snap) => {
            setContract(snap.empty ? null : { contractId: snap.docs[0].id, ...snap.docs[0].data() } as Contract);
            setLoading(false);
        }, (err) => { console.error('useMyContract:', err.message); setLoading(false); });

        return () => unsub();
    }, [tenantId]);

    const daysRemaining = (() => {
        if (!contract?.endDate) return null;
        try {
            const end = (contract.endDate as any).toDate?.() ?? new Date(contract.endDate as any);
            return Math.ceil((end.getTime() - Date.now()) / 86400000);
        } catch { return null; }
    })();

    return {
        contract, isLoading, daysRemaining,
        isExpiringSoon: daysRemaining !== null && daysRemaining > 0 && daysRemaining <= 30,
        isExpired: daysRemaining !== null && daysRemaining <= 0,
    };
}

// ─── HOOK 6: useIncidents ────────────────────────────────
export function useIncidents(options: {
    buildingId?: string; roomId?: string;
    status?: string; maxItems?: number;
}) {
    const { buildingId, roomId, status = 'all', maxItems = 50 } = options;
    const [incidents, setIncidents] = useState<Incident[]>([]);
    const [isLoading, setLoading] = useState(true);

    useEffect(() => {
        if (!buildingId && !roomId) { setLoading(false); return; }

        const constraints: any[] = [];
        if (buildingId) constraints.push(where('buildingId', '==', buildingId));
        if (roomId) constraints.push(where('roomId', '==', roomId));
        if (status !== 'all') constraints.push(where('status', '==', status));
        // FIX: Bỏ orderBy('createdAt') → sort client-side
        constraints.push(limit(maxItems));

        const q = query(collection(db, COLLECTIONS.INCIDENTS), ...constraints);

        const unsub = onSnapshot(q, (snap) => {
            const data = snap.docs
                .map((d) => ({ incidentId: d.id, ...d.data() } as Incident))
                .sort((a, b) => {
                    const tA = (a as any).createdAt?.toMillis?.() ?? 0;
                    const tB = (b as any).createdAt?.toMillis?.() ?? 0;
                    return tB - tA;
                });
            setIncidents(data);
            setLoading(false);
        }, (err) => { console.error('useIncidents:', err.message); setLoading(false); });

        return () => unsub();
    }, [buildingId, roomId, status]);

    const incidentStats = {
        total: incidents.length,
        pending: incidents.filter((i) => i.status === 'pending').length,
        inProgress: incidents.filter((i) => i.status === 'in_progress').length,
        resolved: incidents.filter((i) => i.status === 'resolved').length,
        critical: incidents.filter((i) => i.severity === 'critical').length,
    };

    return { incidents, incidentStats, isLoading };
}

// ─── HOOK 7: useRoomServices ──────────────────────────────
export function useRoomServices(roomId: string | null) {
    const [roomServices, setRoomServices] = useState<RoomService[]>([]);
    const [isLoading, setLoading] = useState(true);

    useEffect(() => {
        if (!roomId) { setLoading(false); return; }

        const q = query(
            collection(db, COLLECTIONS.ROOM_SERVICES),
            where('roomId', '==', roomId),
            where('isActive', '==', true)
        );

        const unsub = onSnapshot(q, (snap) => {
            setRoomServices(snap.docs.map((d) => ({ rsId: d.id, ...d.data() } as RoomService)));
            setLoading(false);
        }, (err) => { console.error('useRoomServices:', err.message); setLoading(false); });

        return () => unsub();
    }, [roomId]);

    return { roomServices, isLoading };
}

// ─── HOOK 8: useServices ─────────────────────────────────
export function useServices(buildingId: string | null) {
    const [services, setServices] = useState<Service[]>([]);
    const [isLoading, setLoading] = useState(true);

    useEffect(() => {
        if (!buildingId) { setLoading(false); return; }

        // FIX: Bỏ orderBy('name') → sort client-side
        const q = query(
            collection(db, COLLECTIONS.SERVICES),
            where('buildingId', '==', buildingId),
            where('isActive', '==', true)
        );

        const unsub = onSnapshot(q, (snap) => {
            const data = snap.docs
                .map((d) => ({ serviceId: d.id, ...d.data() } as Service))
                .sort((a, b) => (a.name ?? '').localeCompare(b.name ?? '', 'vi'));
            setServices(data);
            setLoading(false);
        }, (err) => { console.error('useServices:', err.message); setLoading(false); });

        return () => unsub();
    }, [buildingId]);

    const servicesByType = {
        utility: services.filter((s) => s.type === 'utility'),
        fixed: services.filter((s) => s.type === 'fixed'),
        usage: services.filter((s) => s.type === 'usage'),
    };

    return { services, servicesByType, isLoading };
}

// ─── HOOK 9: useDebounce ─────────────────────────────────
export function useDebounce<T>(value: T, delayMs: number = 400): T {
    const [debouncedValue, setDebouncedValue] = useState<T>(value);

    useEffect(() => {
        const timer = setTimeout(() => setDebouncedValue(value), delayMs);
        return () => clearTimeout(timer);
    }, [value, delayMs]);

    return debouncedValue;
}

// ─── HOOK 10: usePrevious ────────────────────────────────
export function usePrevious<T>(value: T): T | undefined {
    const ref = useRef<T | undefined>(undefined);
    useEffect(() => { ref.current = value; }, [value]);
    return ref.current;
}