// src/services/notification.service.ts

import * as ExpoNotifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import {
    collection, addDoc, query, where,
    onSnapshot, updateDoc, doc, serverTimestamp,
    getDocs, Unsubscribe,
} from 'firebase/firestore';

import { db } from '../config/firebase';
import { COLLECTIONS } from '../config/constants';
import { Notification as AppNotification, Incident } from '../types';

const isExpoGo = Constants.appOwnership === 'expo';

export function configureNotificationHandler() {
    ExpoNotifications.setNotificationHandler({
        handleNotification: async () => ({
            shouldShowBanner: true,
            shouldShowList: true,
            shouldPlaySound: true,
            shouldSetBadge: true,
        }),
    });
}

export const setupNotifications = configureNotificationHandler;

export async function registerForPushNotifications(): Promise<string | null> {
    if (!Device.isDevice || isExpoGo) return null;
    const { status: existing } = await ExpoNotifications.getPermissionsAsync();
    let finalStatus = existing;
    if (existing !== 'granted') {
        const { status } = await ExpoNotifications.requestPermissionsAsync();
        finalStatus = status;
    }
    if (finalStatus !== 'granted') return null;
    try {
        const tokenData = await ExpoNotifications.getExpoPushTokenAsync({
            projectId: 'your-expo-project-id',
        });
        return tokenData.data;
    } catch { return null; }
}

// ── Subscribe realtime ────────────────────────────────────
export function subscribeNotifications(
    userId: string,
    callback: (notifications: AppNotification[]) => void
): Unsubscribe {
    const q = query(
        collection(db, COLLECTIONS.NOTIFICATIONS),
        where('userId', '==', userId)
    );
    return onSnapshot(q, (snap) => {
        const data = snap.docs
            .map((d) => ({ notiId: d.id, ...d.data() } as AppNotification))
            .sort((a, b) => {
                const tA = (a as any).createdAt?.toMillis?.() ?? 0;
                const tB = (b as any).createdAt?.toMillis?.() ?? 0;
                return tB - tA;
            });
        callback(data);
    }, (err) => { console.error('subscribeNotifications:', err.message); callback([]); });
}

export async function markNotificationRead(notiId: string): Promise<void> {
    await updateDoc(doc(db, COLLECTIONS.NOTIFICATIONS, notiId), {
        isRead: true, readAt: serverTimestamp(),
    });
}

// ── Lưu thông báo nội bộ vào Firestore ───────────────────
export async function sendInternalNotification(params: {
    userId: string;
    senderId: string;
    title: string;
    body: string;
    type: AppNotification['type'];
    refId: string;
    refType: string;
    priority?: string;
}): Promise<void> {
    await addDoc(collection(db, COLLECTIONS.NOTIFICATIONS), {
        ...params,
        priority: params.priority ?? 'normal',
        isRead: false, readAt: null,
        deepLink: '', imageUrl: '',
        createdAt: serverTimestamp(),
    });
}

// ── Lấy FCM token của user ────────────────────────────────
async function getUserPushToken(userId: string): Promise<string | null> {
    try {
        const snap = await getDocs(query(
            collection(db, COLLECTIONS.USERS),
            where('uid', '==', userId)
        ));
        if (snap.empty) return null;
        return snap.docs[0].data().fcmToken ?? null;
    } catch { return null; }
}

// ── Gửi Expo push notification ────────────────────────────
async function sendExpoPush(params: {
    to: string;
    title: string;
    body: string;
    data?: Record<string, any>;
}): Promise<void> {
    const { to, title, body, data } = params;
    if (!to || !to.startsWith('ExponentPushToken')) return;
    try {
        await fetch('https://exp.host/--/api/v2/push/send', {
            method: 'POST',
            headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
            body: JSON.stringify({ to, title, body, sound: 'default', data: data ?? {}, channelId: 'default', priority: 'high' }),
        });
    } catch (e) { console.error('Expo push error:', e); }
}

// ── Gửi local notification (khi app đang mở) ─────────────
export async function sendLocalNotification(
    title: string, body: string, data?: Record<string, any>
): Promise<void> {
    if (isExpoGo) return;
    await ExpoNotifications.scheduleNotificationAsync({
        content: { title, body, sound: true, data: data ?? {} },
        trigger: null,
    });
}

// ════════════════════════════════════════════════════════
// HELPER FUNCTIONS — gọi khi có sự kiện
// ════════════════════════════════════════════════════════

// Admin tạo hóa đơn → thông báo tenant
export async function notifyNewInvoice(params: {
    tenantId: string;
    month: string;
    totalAmount: number;
    invoiceId: string;
}): Promise<void> {
    const { tenantId, month, totalAmount, invoiceId } = params;
    const title = '💳 Hóa đơn tháng mới';
    const body = `Hóa đơn tháng ${month}: ${totalAmount.toLocaleString('vi-VN')}₫. Vui lòng thanh toán đúng hạn.`;

    await sendInternalNotification({
        userId: tenantId, senderId: 'system',
        title, body, type: 'invoice', refId: invoiceId, refType: 'invoice', priority: 'high',
    });
    const token = await getUserPushToken(tenantId);
    if (token) await sendExpoPush({ to: token, title, body, data: { type: 'invoice', invoiceId } });
}

// Admin xác nhận thu tiền → thông báo tenant
export async function notifyPaymentConfirmed(params: {
    tenantId: string;
    amount: number;
    invoiceId: string;
    month: string;
}): Promise<void> {
    const { tenantId, amount, invoiceId, month } = params;
    const title = '✅ Thanh toán xác nhận';
    const body = `Đã xác nhận thanh toán ${amount.toLocaleString('vi-VN')}₫ hóa đơn tháng ${month}.`;

    await sendInternalNotification({
        userId: tenantId, senderId: 'system',
        title, body, type: 'payment', refId: invoiceId, refType: 'invoice',
    });
    const token = await getUserPushToken(tenantId);
    if (token) await sendExpoPush({ to: token, title, body, data: { type: 'payment', invoiceId } });
}

// Tenant báo sự cố → thông báo Admin
export async function notifyNewIncident(params: {
    adminId: string;
    tenantName: string;
    roomNumber: string;
    title: string;
    severity: string;
    incidentId: string;
    reportedBy: string;
}): Promise<void> {
    const { adminId, tenantName, roomNumber, title, severity, incidentId, reportedBy } = params;
    const sevMap: Record<string, string> = { low: 'Thấp', medium: 'Trung bình', high: 'Cao', critical: 'Khẩn cấp' };
    const notiTitle = '🔧 Sự cố mới';
    const body = `${tenantName} (Phòng ${roomNumber}) báo: ${title}. Mức: ${sevMap[severity] ?? severity}.`;

    await sendInternalNotification({
        userId: adminId, senderId: reportedBy,
        title: notiTitle, body, type: 'incident', refId: incidentId, refType: 'incident',
        priority: severity === 'critical' ? 'high' : 'normal',
    });
    const token = await getUserPushToken(adminId);
    if (token) await sendExpoPush({ to: token, title: notiTitle, body, data: { type: 'incident', incidentId } });
}

// Admin cập nhật sự cố → thông báo tenant
export async function notifyIncidentUpdated(params: {
    tenantId: string;
    title: string;
    status: string;
    incidentId: string;
}): Promise<void> {
    const { tenantId, title, status, incidentId } = params;
    const stMap: Record<string, string> = {
        in_progress: 'đang được xử lý', resolved: 'đã được giải quyết', assigned: 'đã giao kỹ thuật',
    };
    const notiTitle = '🔧 Cập nhật sự cố';
    const body = `Sự cố "${title}" ${stMap[status] ?? status}.`;

    await sendInternalNotification({
        userId: tenantId, senderId: 'system',
        title: notiTitle, body, type: 'incident', refId: incidentId, refType: 'incident',
    });
    const token = await getUserPushToken(tenantId);
    if (token) await sendExpoPush({ to: token, title: notiTitle, body, data: { type: 'incident', incidentId } });
}

// Tenant gửi yêu cầu dịch vụ → thông báo Admin
export async function notifyServiceRequest(params: {
    adminId: string;
    tenantName: string;
    serviceName: string;
    requestId: string;
    tenantId: string;
}): Promise<void> {
    const { adminId, tenantName, serviceName, requestId, tenantId } = params;
    const title = '🛎️ Yêu cầu dịch vụ mới';
    const body = `${tenantName} yêu cầu dịch vụ: ${serviceName}.`;

    await sendInternalNotification({
        userId: adminId, senderId: tenantId,
        title, body, type: 'service', refId: requestId, refType: 'service_request',
    });
    const token = await getUserPushToken(adminId);
    if (token) await sendExpoPush({ to: token, title, body, data: { type: 'service', requestId } });
}

// Admin duyệt/từ chối dịch vụ → thông báo tenant
export async function notifyServiceRequestResult(params: {
    tenantId: string;
    serviceName: string;
    status: 'approved' | 'rejected';
    processNote: string;
    requestId: string;
}): Promise<void> {
    const { tenantId, serviceName, status, processNote, requestId } = params;
    const approved = status === 'approved';
    const notiTitle = approved ? '✅ Yêu cầu dịch vụ được duyệt' : '❌ Yêu cầu dịch vụ bị từ chối';
    const body = approved
        ? `Yêu cầu "${serviceName}" đã được chấp nhận.`
        : `Yêu cầu "${serviceName}" bị từ chối.${processNote ? ' Lý do: ' + processNote : ''}`;

    await sendInternalNotification({
        userId: tenantId, senderId: 'system',
        title: notiTitle, body, type: 'service', refId: requestId, refType: 'service_request',
    });
    const token = await getUserPushToken(tenantId);
    if (token) await sendExpoPush({ to: token, title: notiTitle, body, data: { type: 'service', requestId } });
}

// HĐ sắp hết hạn → thông báo cả 2
export async function notifyContractExpiring(params: {
    tenantId: string;
    adminId: string;
    contractCode: string;
    daysLeft: number;
    contractId: string;
}): Promise<void> {
    const { tenantId, adminId, contractCode, daysLeft, contractId } = params;
    const title = '📋 Hợp đồng sắp hết hạn';
    const body = `Hợp đồng ${contractCode} còn ${daysLeft} ngày. Liên hệ chủ nhà để gia hạn.`;

    await sendInternalNotification({ userId: tenantId, senderId: 'system', title, body, type: 'contract', refId: contractId, refType: 'contract', priority: 'high' });
    await sendInternalNotification({ userId: adminId, senderId: 'system', title, body, type: 'contract', refId: contractId, refType: 'contract' });

    const [tToken, aToken] = await Promise.all([getUserPushToken(tenantId), getUserPushToken(adminId)]);
    if (tToken) await sendExpoPush({ to: tToken, title, body, data: { type: 'contract', contractId } });
    if (aToken) await sendExpoPush({ to: aToken, title, body, data: { type: 'contract', contractId } });
}

// ── Báo sự cố (giữ lại hàm cũ) ──────────────────────────
export async function reportIncident(params: {
    roomId: string; buildingId: string; reportedBy: string;
    title: string; description: string;
    type: Incident['type']; severity: Incident['severity'];
    imageUris: string[]; adminUid: string;
}): Promise<string> {
    const { imageUris, adminUid, ...rest } = params;

    let imageUrls: string[] = [];
    if (imageUris.length > 0) {
        try {
            const { uploadMultipleImages } = await import('./storage.service');
            const tempId = Math.random().toString(36).slice(2, 10);
            imageUrls = await uploadMultipleImages(imageUris, `incidents/${tempId}`);
        } catch (e) { console.warn('Upload incident images failed:', e); }
    }

    const incidentCode = `SC${new Date().getFullYear()}-${Math.floor(Math.random() * 9000) + 1000}`;

    const incRef = await addDoc(collection(db, COLLECTIONS.INCIDENTS), {
        ...rest, incidentCode, images: imageUrls, status: 'pending',
        resolvedAt: null, resolvedNote: '', estimatedCost: 0, actualCost: 0,
        createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    });

    await sendInternalNotification({
        userId: adminUid, senderId: params.reportedBy,
        title: `Sự cố mới: ${params.title}`,
        body: `Phòng có sự cố mức "${params.severity}". Nhấn để xem chi tiết.`,
        type: 'incident', refId: incRef.id, refType: 'incident',
    });

    return incRef.id;
}

// ── Nhắc đóng tiền có lịch (giữ lại hàm cũ) ─────────────
export async function schedulePaymentReminder(params: {
    invoiceCode: string; amount: number; dueDate: Date;
}): Promise<void> {
    if (isExpoGo) return;
    const { invoiceCode, amount, dueDate } = params;
    const reminderDate = new Date(dueDate);
    reminderDate.setDate(reminderDate.getDate() - 3);
    if (reminderDate <= new Date()) return;
    await ExpoNotifications.scheduleNotificationAsync({
        content: {
            title: '💰 Nhắc đóng tiền phòng',
            body: `Hóa đơn ${invoiceCode} — ${amount.toLocaleString('vi-VN')}₫ đến hạn trong 3 ngày.`,
            sound: true, data: { type: 'payment_reminder', invoiceCode },
        },
        trigger: {
            type: ExpoNotifications.SchedulableTriggerInputTypes.DATE,
            date: reminderDate,
        },
    });
}