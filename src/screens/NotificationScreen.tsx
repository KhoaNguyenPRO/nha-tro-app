// src/screens/NotificationScreen.tsx
// Màn hình thông báo dùng chung Admin + Tenant

import React, { useEffect, useState } from 'react';
import {
    View, Text, FlatList, TouchableOpacity,
    StyleSheet, ActivityIndicator, RefreshControl,
} from 'react-native';
import {
    collection, query, where, onSnapshot,
    updateDoc, doc, deleteDoc, writeBatch, getDocs,
} from 'firebase/firestore';

import { db } from '../config/firebase';
import { APP_COLORS, FONTS, COLLECTIONS } from '../config/constants';
import { useAppSelector } from '../store';

interface Noti {
    notiId: string;
    title: string;
    body: string;
    type: string;
    isRead: boolean;
    createdAt: any;
    refId?: string;
    priority?: string;
}

const TYPE_CFG: Record<string, { icon: string; color: string; bg: string }> = {
    invoice: { icon: '💳', color: '#2563EB', bg: '#EFF6FF' },
    payment: { icon: '✅', color: '#16A34A', bg: '#F0FDF4' },
    incident: { icon: '🔧', color: '#DC2626', bg: '#FEF2F2' },
    contract: { icon: '📋', color: '#7C3AED', bg: '#F5F3FF' },
    service: { icon: '🛎️', color: '#D97706', bg: '#FFFBEB' },
    chat: { icon: '💬', color: '#0891B2', bg: '#ECFEFF' },
    system: { icon: '🔔', color: '#6B7280', bg: '#F3F4F6' },
    general: { icon: '📢', color: '#6B7280', bg: '#F3F4F6' },
};

function fmtTime(ts: any): string {
    if (!ts) return '';
    try {
        const d = ts?.toDate?.() ?? new Date(ts);
        const now = new Date();
        const diff = Math.floor((now.getTime() - d.getTime()) / 1000);
        if (diff < 60) return 'Vừa xong';
        if (diff < 3600) return `${Math.floor(diff / 60)} phút trước`;
        if (diff < 86400) return `${Math.floor(diff / 3600)} giờ trước`;
        if (diff < 86400 * 7) return `${Math.floor(diff / 86400)} ngày trước`;
        return d.toLocaleDateString('vi-VN');
    } catch { return ''; }
}

export default function NotificationScreen({ navigation }: any) {
    const { user } = useAppSelector((s) => s.auth);
    const [notis, setNotis] = useState<Noti[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [filter, setFilter] = useState<'all' | 'unread'>('all');

    useEffect(() => {
        if (!user?.uid) return;
        const q = query(
            collection(db, COLLECTIONS.NOTIFICATIONS),
            where('userId', '==', user.uid)
        );
        const unsub = onSnapshot(q, (snap) => {
            const data = snap.docs
                .map(d => ({ notiId: d.id, ...d.data() } as Noti))
                .sort((a, b) =>
                    (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)
                );
            setNotis(data);
            setIsLoading(false);
            setRefreshing(false);
        }, err => {
            console.error('Notifications:', err.message);
            setIsLoading(false);
        });
        return () => unsub();
    }, [user?.uid]);

    const markRead = async (notiId: string) => {
        try {
            await updateDoc(doc(db, COLLECTIONS.NOTIFICATIONS, notiId), { isRead: true });
        } catch (e) { console.error(e); }
    };

    const markAllRead = async () => {
        const unread = notis.filter(n => !n.isRead);
        if (!unread.length) return;
        const batch = writeBatch(db);
        unread.forEach(n => batch.update(doc(db, COLLECTIONS.NOTIFICATIONS, n.notiId), { isRead: true }));
        await batch.commit();
    };

    const deleteNoti = async (notiId: string) => {
        try {
            await deleteDoc(doc(db, COLLECTIONS.NOTIFICATIONS, notiId));
        } catch (e) { console.error(e); }
    };

    const displayed = filter === 'unread' ? notis.filter(n => !n.isRead) : notis;
    const unreadCount = notis.filter(n => !n.isRead).length;

    const renderItem = ({ item }: { item: Noti }) => {
        const cfg = TYPE_CFG[item.type] ?? TYPE_CFG.general;
        return (
            <TouchableOpacity
                style={[s.card, !item.isRead && s.cardUnread]}
                onPress={() => markRead(item.notiId)}
                onLongPress={() => deleteNoti(item.notiId)}
                activeOpacity={0.8}
            >
                <View style={[s.iconBox, { backgroundColor: cfg.bg }]}>
                    <Text style={{ fontSize: 20 }}>{cfg.icon}</Text>
                </View>
                <View style={{ flex: 1 }}>
                    <View style={s.cardTop}>
                        <Text style={[s.cardTitle, !item.isRead && s.cardTitleUnread]} numberOfLines={1}>
                            {item.title}
                        </Text>
                        {item.priority === 'high' && (
                            <View style={s.highBadge}>
                                <Text style={s.highBadgeText}>Quan trọng</Text>
                            </View>
                        )}
                    </View>
                    <Text style={s.cardBody} numberOfLines={2}>{item.body}</Text>
                    <Text style={s.cardTime}>{fmtTime(item.createdAt)}</Text>
                </View>
                {!item.isRead && <View style={[s.dot, { backgroundColor: cfg.color }]} />}
            </TouchableOpacity>
        );
    };

    return (
        <View style={{ flex: 1, backgroundColor: '#F4F6FB' }}>
            {/* Header */}
            <View style={s.header}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={s.backBtn}>
                    <Text style={s.backBtnText}>←</Text>
                </TouchableOpacity>
                <Text style={s.headerTitle}>
                    Thông báo {unreadCount > 0 ? `(${unreadCount})` : ''}
                </Text>
                <TouchableOpacity onPress={markAllRead} disabled={unreadCount === 0}>
                    <Text style={[s.markAllBtn, unreadCount === 0 && { opacity: 0.3 }]}>
                        Đọc hết
                    </Text>
                </TouchableOpacity>
            </View>

            {/* Filter tabs */}
            <View style={s.tabs}>
                {(['all', 'unread'] as const).map(f => (
                    <TouchableOpacity
                        key={f}
                        style={[s.tab, filter === f && s.tabActive]}
                        onPress={() => setFilter(f)}
                    >
                        <Text style={[s.tabText, filter === f && s.tabTextActive]}>
                            {f === 'all' ? `Tất cả (${notis.length})` : `Chưa đọc (${unreadCount})`}
                        </Text>
                    </TouchableOpacity>
                ))}
            </View>

            {isLoading ? (
                <View style={s.loadCenter}>
                    <ActivityIndicator size="large" color={APP_COLORS.primary} />
                </View>
            ) : (
                <FlatList
                    data={displayed}
                    keyExtractor={n => n.notiId}
                    renderItem={renderItem}
                    contentContainerStyle={s.list}
                    refreshControl={
                        <RefreshControl
                            refreshing={refreshing}
                            onRefresh={() => setRefreshing(true)}
                            tintColor={APP_COLORS.primary}
                        />
                    }
                    ListEmptyComponent={
                        <View style={s.empty}>
                            <Text style={{ fontSize: 48 }}>🔔</Text>
                            <Text style={s.emptyTitle}>
                                {filter === 'unread' ? 'Không có thông báo chưa đọc' : 'Chưa có thông báo nào'}
                            </Text>
                            <Text style={s.emptySub}>Giữ lâu để xóa thông báo</Text>
                        </View>
                    }
                    ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
                />
            )}
        </View>
    );
}

const s = StyleSheet.create({
    header: {
        flexDirection: 'row', alignItems: 'center',
        backgroundColor: '#FFFFFF',
        paddingHorizontal: 16, paddingTop: 56, paddingBottom: 14,
        borderBottomWidth: 1, borderBottomColor: '#E8ECF4',
    },
    backBtn: { width: 36 },
    backBtnText: { fontSize: 22, color: APP_COLORS.primary },
    headerTitle: { flex: 1, fontSize: 17, fontFamily: FONTS.bold, color: '#1A2340', textAlign: 'center' },
    markAllBtn: { fontSize: 13, color: APP_COLORS.primary, fontFamily: FONTS.medium },

    tabs: { flexDirection: 'row', backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderBottomColor: '#E8ECF4' },
    tab: { flex: 1, paddingVertical: 12, alignItems: 'center' },
    tabActive: { borderBottomWidth: 2, borderBottomColor: APP_COLORS.primary },
    tabText: { fontSize: 14, color: APP_COLORS.textMuted, fontFamily: FONTS.medium },
    tabTextActive: { color: APP_COLORS.primary, fontFamily: FONTS.bold },

    loadCenter: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    list: { padding: 12, paddingBottom: 40 },

    card: {
        flexDirection: 'row', alignItems: 'flex-start', gap: 12,
        backgroundColor: '#FFFFFF', borderRadius: 14,
        padding: 14, borderWidth: 1, borderColor: '#E8ECF4',
    },
    cardUnread: { borderColor: '#BFDBFE', backgroundColor: '#FAFCFF' },
    iconBox: { width: 44, height: 44, borderRadius: 12, justifyContent: 'center', alignItems: 'center', flexShrink: 0 },
    cardTop: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 3 },
    cardTitle: { flex: 1, fontSize: 14, fontFamily: FONTS.medium, color: '#6B7280' },
    cardTitleUnread: { fontFamily: FONTS.bold, color: '#1A2340' },
    cardBody: { fontSize: 13, color: APP_COLORS.textMuted, fontFamily: FONTS.regular, lineHeight: 18 },
    cardTime: { fontSize: 11, color: '#B0B7C3', fontFamily: FONTS.regular, marginTop: 4 },
    highBadge: { backgroundColor: '#FEF2F2', borderRadius: 4, paddingHorizontal: 6, paddingVertical: 2 },
    highBadgeText: { fontSize: 10, color: '#DC2626', fontFamily: FONTS.bold },
    dot: { width: 8, height: 8, borderRadius: 4, marginTop: 4, flexShrink: 0 },

    empty: { alignItems: 'center', paddingTop: 80, gap: 10 },
    emptyTitle: { fontSize: 16, fontFamily: FONTS.semiBold, color: '#1A2340' },
    emptySub: { fontSize: 13, color: APP_COLORS.textMuted, fontFamily: FONTS.regular },
});
