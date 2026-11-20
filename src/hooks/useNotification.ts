// src/hooks/useNotification.ts

import { useEffect, useState, useCallback, useRef } from 'react';
import * as ExpoNotifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import {
    collection, query, where,
    onSnapshot, updateDoc, doc,
    serverTimestamp, limit,
} from 'firebase/firestore';

import { db } from '../config/firebase';
import { COLLECTIONS } from '../config/constants';
import { useAppSelector } from '../store';
import { Notification as AppNoti, NotificationType } from '../types';

const isExpoGo = Constants.appOwnership === 'expo';

// ── Cấu hình handler — gọi từ App.tsx ────────────────────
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

// ── Đăng ký push token ────────────────────────────────────
async function registerForPushNotifications(): Promise<string | null> {
    if (!Device.isDevice || isExpoGo) return null;
    const { status: existing } = await ExpoNotifications.getPermissionsAsync();
    let finalStatus = existing;
    if (existing !== 'granted') {
        const { status } = await ExpoNotifications.requestPermissionsAsync();
        finalStatus = status;
    }
    if (finalStatus !== 'granted') return null;
    try {
        const token = await ExpoNotifications.getExpoPushTokenAsync({
            projectId: 'your-expo-project-id',
        });
        return token.data;
    } catch { return null; }
}

// ════════════════════════════════════════════════════════
// HOOK CHÍNH
// Nhận userId tùy chọn (từ AppNavigator) hoặc lấy từ Redux
// ════════════════════════════════════════════════════════
export function useNotification(externalUserId?: string) {
    const { user } = useAppSelector((s) => s.auth);
    const userId = externalUserId ?? user?.uid;

    const [notifications, setNotifications] = useState<AppNoti[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [unreadCount, setUnreadCount] = useState(0);
    const [pushToken, setPushToken] = useState<string | null>(null);

    const receiveSub = useRef<ExpoNotifications.Subscription | null>(null);
    const responseSub = useRef<ExpoNotifications.Subscription | null>(null);

    // ── Đăng ký push + listeners ─────────────────────────
    useEffect(() => {
        if (!isExpoGo) {
            registerForPushNotifications().then(token => {
                if (token) setPushToken(token);
            });
        }

        receiveSub.current = ExpoNotifications.addNotificationReceivedListener(n => {
            console.log('📬 Notification:', n.request.content.title);
        });
        responseSub.current = ExpoNotifications.addNotificationResponseReceivedListener(r => {
            console.log('👆 Tapped:', r.notification.request.content.data);
        });

        return () => {
            receiveSub.current?.remove();
            responseSub.current?.remove();
        };
    }, []);

    // ── Lắng nghe Firestore realtime ─────────────────────
    useEffect(() => {
        if (!userId) { setIsLoading(false); return; }

        const q = query(
            collection(db, COLLECTIONS.NOTIFICATIONS),
            where('userId', '==', userId),
            limit(30)
        );

        const unsub = onSnapshot(q, (snap) => {
            const data = snap.docs
                .map(d => ({ notiId: d.id, ...d.data() } as AppNoti))
                .sort((a, b) =>
                    ((b as any).createdAt?.toMillis?.() ?? 0) -
                    ((a as any).createdAt?.toMillis?.() ?? 0)
                );
            setNotifications(data);
            setUnreadCount(data.filter(n => !n.isRead).length);
            setIsLoading(false);
        }, err => {
            console.error('useNotification:', err.message);
            setIsLoading(false);
        });

        return () => unsub();
    }, [userId]);

    // ── Cập nhật badge ────────────────────────────────────
    useEffect(() => {
        ExpoNotifications.setBadgeCountAsync(unreadCount).catch(() => { });
    }, [unreadCount]);

    // ── Mark read ────────────────────────────────────────
    const markAsRead = useCallback(async (notiId: string) => {
        try {
            await updateDoc(doc(db, COLLECTIONS.NOTIFICATIONS, notiId), {
                isRead: true, readAt: serverTimestamp(),
            });
        } catch (e) { console.error('markAsRead:', e); }
    }, []);

    const markAllAsRead = useCallback(async () => {
        const unread = notifications.filter(n => !n.isRead);
        if (!unread.length) return;
        await Promise.all(
            unread.map(n => updateDoc(doc(db, COLLECTIONS.NOTIFICATIONS, n.notiId), {
                isRead: true, readAt: serverTimestamp(),
            }))
        ).catch(e => console.error('markAllAsRead:', e));
    }, [notifications]);

    const getByType = useCallback(
        (type: NotificationType) => notifications.filter(n => n.type === type),
        [notifications]
    );

    const groupedByDate = notifications.reduce<Record<string, AppNoti[]>>((groups, noti) => {
        let dateKey = 'Không xác định';
        try {
            const d = (noti.createdAt as any)?.toDate?.() ?? new Date();
            const today = new Date();
            const yesterday = new Date(today);
            yesterday.setDate(today.getDate() - 1);
            if (d.toDateString() === today.toDateString()) dateKey = 'Hôm nay';
            else if (d.toDateString() === yesterday.toDateString()) dateKey = 'Hôm qua';
            else dateKey = d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
        } catch { }
        if (!groups[dateKey]) groups[dateKey] = [];
        groups[dateKey].push(noti);
        return groups;
    }, {});

    return {
        notifications, unreadCount, isLoading, pushToken,
        markAsRead, markAllAsRead, getByType, groupedByDate,
        invoiceNotis: getByType('invoice'),
        incidentNotis: getByType('incident'),
        paymentNotis: getByType('payment'),
    };
}

// ── Hook nhắc nhở local ───────────────────────────────────
export function useLocalNotification() {
    const schedulePaymentReminder = useCallback(async (params: {
        invoiceCode: string; amount: number; dueDate: Date;
    }) => {
        if (isExpoGo) return;
        const { invoiceCode, amount, dueDate } = params;
        const d = new Date(dueDate);
        d.setDate(d.getDate() - 3);
        if (d <= new Date()) return;
        await ExpoNotifications.scheduleNotificationAsync({
            content: {
                title: '💰 Nhắc đóng tiền phòng',
                body: `${invoiceCode} — ${amount.toLocaleString('vi-VN')}₫ đến hạn trong 3 ngày.`,
                sound: true,
            },
            trigger: { type: ExpoNotifications.SchedulableTriggerInputTypes.DATE, date: d },
        });
    }, []);

    const scheduleContractExpiry = useCallback(async (params: {
        contractCode: string; endDate: Date; daysBeforeExpiry?: number;
    }) => {
        if (isExpoGo) return;
        const { contractCode, endDate, daysBeforeExpiry = 30 } = params;
        const d = new Date(endDate);
        d.setDate(d.getDate() - daysBeforeExpiry);
        if (d <= new Date()) return;
        await ExpoNotifications.scheduleNotificationAsync({
            content: {
                title: '📋 Hợp đồng sắp hết hạn',
                body: `${contractCode} còn ${daysBeforeExpiry} ngày. Liên hệ chủ nhà để gia hạn.`,
                sound: true,
            },
            trigger: { type: ExpoNotifications.SchedulableTriggerInputTypes.DATE, date: d },
        });
    }, []);

    const cancelAllScheduled = useCallback(async () => {
        await ExpoNotifications.cancelAllScheduledNotificationsAsync();
    }, []);

    const sendImmediate = useCallback(async (
        title: string, body: string, data?: Record<string, any>
    ) => {
        if (isExpoGo) return;
        await ExpoNotifications.scheduleNotificationAsync({
            content: { title, body, sound: true, data: data ?? {} },
            trigger: null,
        });
    }, []);

    return { schedulePaymentReminder, scheduleContractExpiry, cancelAllScheduled, sendImmediate };
}