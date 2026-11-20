import {
    collection, doc, addDoc, updateDoc, getDoc,
    getDocs, query, where, onSnapshot,
    serverTimestamp, Timestamp, Unsubscribe,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { COLLECTIONS } from '../config/constants';
import { Invoice, InvoiceDetail, UtilityReading, Room, Contract } from '../types';

// Tạo mã hóa đơn
function genInvoiceCode(roomNumber: string, month: string): string {
    return `HD-${roomNumber}-${month.replace('-', '')}`;
}

// ─── Lắng nghe danh sách hóa đơn theo tòa nhà ────────────────────────────
// FIX: Bỏ orderBy('createdAt') → sort client-side
export function subscribeInvoices(
    buildingId: string,
    month: string,
    callback: (invoices: Invoice[]) => void
): Unsubscribe {
    const q = query(
        collection(db, COLLECTIONS.INVOICES),
        where('buildingId', '==', buildingId),
        where('month', '==', month)
        // orderBy đã xóa
    );
    return onSnapshot(
        q,
        (snap) => {
            const invoices = snap.docs
                .map((d) => ({ invoiceId: d.id, ...d.data() } as Invoice))
                // Sort client-side: mới nhất trước
                .sort((a, b) => {
                    const tA = (a as any).createdAt?.toMillis?.() ?? 0;
                    const tB = (b as any).createdAt?.toMillis?.() ?? 0;
                    return tB - tA;
                });
            callback(invoices);
        },
        (error) => {
            console.error('subscribeInvoices error:', error.message);
            callback([]);
        }
    );
}

// ─── Hóa đơn của tenant ───────────────────────────────────────────────────
// FIX: Bỏ orderBy('createdAt') → sort client-side
export function subscribeMyInvoices(
    tenantId: string,
    callback: (invoices: Invoice[]) => void
): Unsubscribe {
    const q = query(
        collection(db, COLLECTIONS.INVOICES),
        where('tenantId', '==', tenantId)
        // orderBy đã xóa
    );
    return onSnapshot(
        q,
        (snap) => {
            const invoices = snap.docs
                .map((d) => ({ invoiceId: d.id, ...d.data() } as Invoice))
                .sort((a, b) => {
                    const tA = (a as any).createdAt?.toMillis?.() ?? 0;
                    const tB = (b as any).createdAt?.toMillis?.() ?? 0;
                    return tB - tA;
                });
            callback(invoices);
        },
        (error) => {
            console.error('subscribeMyInvoices error:', error.message);
            callback([]);
        }
    );
}

// ─── Lấy chi tiết hóa đơn ────────────────────────────────────────────────
export async function getInvoiceDetails(
    invoiceId: string
): Promise<InvoiceDetail[]> {
    const q = query(
        collection(db, COLLECTIONS.INVOICE_DETAILS),
        where('invoiceId', '==', invoiceId)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ detailId: d.id, ...d.data() } as InvoiceDetail));
}

// ─── Tạo hóa đơn tháng tự động ───────────────────────────────────────────
export async function generateMonthlyInvoice(params: {
    room: Room;
    contract: Contract;
    tenantId: string;
    buildingId: string;
    month: string;
    electricStart: number;
    electricEnd: number;
    waterStart: number;
    waterEnd: number;
    additionalServices: {
        serviceId: string; name: string;
        unit: string; quantity: number; unitPrice: number;
    }[];
    generatedBy: string;
}): Promise<string> {
    const {
        room, contract, tenantId, buildingId, month,
        electricStart, electricEnd, waterStart, waterEnd,
        additionalServices, generatedBy,
    } = params;

    const electricUsage = electricEnd - electricStart;
    const waterUsage = waterEnd - waterStart;
    const electricAmount = electricUsage * contract.electricPrice;
    const waterAmount = waterUsage * contract.waterPrice;
    const serviceAmount = additionalServices.reduce(
        (sum, s) => sum + s.quantity * s.unitPrice, 0
    );
    const totalAmount = room.monthlyRent + electricAmount + waterAmount + serviceAmount;

    const dueDate = new Date();
    dueDate.setDate(contract.paymentDueDay);
    dueDate.setMonth(dueDate.getMonth() + 1);

    // Lưu chỉ số điện nước
    await addDoc(collection(db, COLLECTIONS.UTILITY_READINGS), {
        roomId: room.roomId, buildingId, month,
        electricStart, electricEnd, electricUsage,
        waterStart, waterEnd, waterUsage,
        readingDate: serverTimestamp(),
        recordedBy: generatedBy,
        images: [], note: '',
        createdAt: serverTimestamp(),
    });

    // Tạo hóa đơn
    const invoiceRef = await addDoc(collection(db, COLLECTIONS.INVOICES), {
        invoiceCode: genInvoiceCode(room.roomNumber, month),
        roomId: room.roomId,
        tenantId,
        contractId: contract.contractId,
        buildingId,
        month,
        rentAmount: room.monthlyRent,
        electricAmount,
        waterAmount,
        serviceAmount,
        discountAmount: 0,
        penaltyAmount: 0,
        totalAmount,
        paidAmount: 0,
        remainingAmount: totalAmount,
        dueDate: Timestamp.fromDate(dueDate),
        status: 'unpaid',
        note: '',
        generatedBy,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
    });

    // Tạo chi tiết hóa đơn
    const details = [
        {
            invoiceId: invoiceRef.id,
            serviceId: 'rent',
            serviceName: 'Tiền thuê phòng',
            unit: 'tháng',
            quantity: 1,
            unitPrice: room.monthlyRent,
            totalPrice: room.monthlyRent,
            description: `Tiền thuê tháng ${month}`,
            createdAt: serverTimestamp(),
        },
        {
            invoiceId: invoiceRef.id,
            serviceId: 'electric',
            serviceName: 'Tiền điện',
            unit: 'kWh',
            quantity: electricUsage,
            unitPrice: contract.electricPrice,
            totalPrice: electricAmount,
            description: `${electricStart} → ${electricEnd} kWh × ${contract.electricPrice.toLocaleString('vi-VN')}đ`,
            createdAt: serverTimestamp(),
        },
        {
            invoiceId: invoiceRef.id,
            serviceId: 'water',
            serviceName: 'Tiền nước',
            unit: 'm³',
            quantity: waterUsage,
            unitPrice: contract.waterPrice,
            totalPrice: waterAmount,
            description: `${waterStart} → ${waterEnd} m³ × ${contract.waterPrice.toLocaleString('vi-VN')}đ`,
            createdAt: serverTimestamp(),
        },
        ...additionalServices.map((s) => ({
            invoiceId: invoiceRef.id,
            serviceId: s.serviceId,
            serviceName: s.name,
            unit: s.unit,
            quantity: s.quantity,
            unitPrice: s.unitPrice,
            totalPrice: s.quantity * s.unitPrice,
            description: `${s.name}: ${s.quantity} ${s.unit} × ${s.unitPrice.toLocaleString('vi-VN')}đ`,
            createdAt: serverTimestamp(),
        })),
    ];

    await Promise.all(
        details.map((d) => addDoc(collection(db, COLLECTIONS.INVOICE_DETAILS), d))
    );

    // Cập nhật chỉ số mới nhất vào phòng
    await updateDoc(doc(db, COLLECTIONS.ROOMS, room.roomId), {
        currentElectricReading: electricEnd,
        currentWaterReading: waterEnd,
        updatedAt: serverTimestamp(),
    });

    return invoiceRef.id;
}

// ─── Cập nhật thanh toán ──────────────────────────────────────────────────
export async function updateInvoicePayment(
    invoiceId: string,
    paidAmount: number,
    totalAmount: number
): Promise<void> {
    const remaining = totalAmount - paidAmount;
    const status: Invoice['status'] =
        remaining <= 0 ? 'paid'
            : paidAmount > 0 ? 'partial'
                : 'unpaid';

    await updateDoc(doc(db, COLLECTIONS.INVOICES, invoiceId), {
        paidAmount,
        remainingAmount: remaining,
        status,
        updatedAt: serverTimestamp(),
    });
}