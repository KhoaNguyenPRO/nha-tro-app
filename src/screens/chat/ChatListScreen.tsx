// src/screens/chat/ChatListScreen.tsx
// Danh sách cuộc trò chuyện (dùng được cho cả admin và tenant)

import React, { useEffect, useState } from 'react';
import {
    View, Text, FlatList, TouchableOpacity,
    StyleSheet, ActivityIndicator, TextInput,
} from 'react-native';
import {
    collection, query, where, onSnapshot,
    orderBy, getDocs, limit,
} from 'firebase/firestore';
import { format } from 'date-fns';
import { vi } from 'date-fns/locale';

import { db } from '../../config/firebase';
import { COLLECTIONS, APP_COLORS, FONTS } from '../../config/constants';
import { useAppSelector } from '../../store';

interface Conversation {
    conversationId: string;
    partnerId: string;
    partnerName: string;
    partnerRole: string;
    lastMessage: string;
    lastTime: any;
    unreadCount: number;
}

export default function ChatListScreen({ navigation }: any) {
    const { user } = useAppSelector((s) => s.auth);
    const [conversations, setConversations] = useState<Conversation[]>([]);
    const [allUsers, setAllUsers] = useState<any[]>([]);
    const [search, setSearch] = useState('');
    const [isLoading, setIsLoading] = useState(true);

    // Load danh sách users để chat
    useEffect(() => {
        getDocs(collection(db, COLLECTIONS.USERS)).then((snap) => {
            setAllUsers(snap.docs
                .map((d) => ({ uid: d.id, ...d.data() }))
                .filter((u: any) => u.uid !== user!.uid)
            );
        });
    }, []);

    // Lắng nghe các tin nhắn mà user này tham gia
    useEffect(() => {
        if (!user?.uid) return;

        const q = query(
            collection(db, 'chat_messages'),
            where('senderId', '==', user.uid),
            limit(100)
        );
        const q2 = query(
            collection(db, 'chat_messages'),
            where('receiverId', '==', user.uid),
            limit(100)
        );

        const buildConversations = (msgs: any[]) => {
            const convMap = new Map<string, any>();
            msgs.forEach((msg) => {
                const cid = msg.conversationId;
                if (!convMap.has(cid) ||
                    (msg.createdAt?.toMillis?.() ?? 0) > (convMap.get(cid).lastTime?.toMillis?.() ?? 0)
                ) {
                    convMap.set(cid, msg);
                }
            });

            const result: Conversation[] = [];
            convMap.forEach((msg, cid) => {
                const partnerId = msg.senderId === user.uid ? msg.receiverId : msg.senderId;
                const partner = allUsers.find((u: any) => u.uid === partnerId);
                result.push({
                    conversationId: cid,
                    partnerId,
                    partnerName: partner?.displayName ?? msg.senderName ?? 'Người dùng',
                    partnerRole: partner?.role ?? 'tenant',
                    lastMessage: msg.isDeleted ? '🗑️ Tin nhắn đã xóa' : (msg.text || '📎 File đính kèm'),
                    lastTime: msg.createdAt,
                    unreadCount: 0,
                });
            });

            return result.sort((a, b) => {
                const tA = a.lastTime?.toMillis?.() ?? 0;
                const tB = b.lastTime?.toMillis?.() ?? 0;
                return tB - tA;
            });
        };

        let sent: any[] = [], received: any[] = [];

        const u1 = onSnapshot(q, (s) => { sent = s.docs.map((d) => ({ msgId: d.id, ...d.data() })); setConversations(buildConversations([...sent, ...received])); setIsLoading(false); });
        const u2 = onSnapshot(q2, (s) => { received = s.docs.map((d) => ({ msgId: d.id, ...d.data() })); setConversations(buildConversations([...sent, ...received])); setIsLoading(false); });

        return () => { u1(); u2(); };
    }, [user?.uid, allUsers]);

    const fmtTime = (ts: any) => {
        try {
            const d = ts?.toDate?.() ?? new Date(ts);
            const now = new Date();
            if (d.toDateString() === now.toDateString()) return format(d, 'HH:mm');
            return format(d, 'dd/MM', { locale: vi });
        } catch { return ''; }
    };

    const startChat = (partner: any) => {
        const ids = [user!.uid, partner.uid].sort();
        const conversationId = ids.join('_');
        navigation.navigate('ChatRoom', {
            conversationId,
            partnerId: partner.uid,
            partnerName: partner.displayName,
        });
    };

    const filteredUsers = allUsers.filter((u: any) =>
        !search || u.displayName?.toLowerCase().includes(search.toLowerCase()) ||
        u.email?.toLowerCase().includes(search.toLowerCase())
    );

    const filteredConvs = conversations.filter((c) =>
        !search || c.partnerName.toLowerCase().includes(search.toLowerCase())
    );

    const initials = (name: string) =>
        name?.split(' ').slice(-2).map((w) => w[0]?.toUpperCase()).join('') ?? '?';

    const roleColor = (role: string) => role === 'admin' ? '#7C3AED' : APP_COLORS.primary;
    const roleLabel = (role: string) => role === 'admin' ? '👑 Admin' : '👤 Người thuê';

    if (isLoading) return <View style={styles.loadCenter}><ActivityIndicator size="large" color={APP_COLORS.primary} /></View>;

    return (
        <View style={{ flex: 1, backgroundColor: '#F9FAFB' }}>
            {/* Header */}
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()}>
                    <Text style={styles.backBtn}>←</Text>
                </TouchableOpacity>
                <Text style={styles.headerTitle}>💬 Chat nội bộ</Text>
                <View style={{ width: 36 }} />
            </View>

            {/* Search */}
            <View style={styles.searchBox}>
                <Text style={styles.searchIcon}>🔍</Text>
                <TextInput
                    style={styles.searchInput}
                    value={search}
                    onChangeText={setSearch}
                    placeholder="Tìm người dùng..."
                    placeholderTextColor={APP_COLORS.textMuted}
                />
                {search ? (
                    <TouchableOpacity onPress={() => setSearch('')}>
                        <Text style={styles.clearBtn}>✕</Text>
                    </TouchableOpacity>
                ) : null}
            </View>

            <FlatList
                data={search ? [] : filteredConvs}
                keyExtractor={(c) => c.conversationId}
                showsVerticalScrollIndicator={false}
                ListHeaderComponent={
                    <View>
                        {/* Danh sách users để bắt đầu chat mới */}
                        <Text style={styles.sectionLabel}>
                            {search ? `Kết quả cho "${search}"` : 'Tất cả người dùng'}
                        </Text>
                        {filteredUsers.map((u: any) => (
                            <TouchableOpacity
                                key={u.uid}
                                style={styles.userRow}
                                onPress={() => startChat(u)}
                            >
                                <View style={[styles.avatar, { backgroundColor: roleColor(u.role) }]}>
                                    <Text style={styles.avatarText}>{initials(u.displayName)}</Text>
                                </View>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.userName}>{u.displayName}</Text>
                                    <Text style={styles.userRole}>{roleLabel(u.role)}</Text>
                                </View>
                                <Text style={styles.chatIcon}>💬</Text>
                            </TouchableOpacity>
                        ))}

                        {!search && filteredConvs.length > 0 && (
                            <Text style={[styles.sectionLabel, { marginTop: 16 }]}>Cuộc trò chuyện gần đây</Text>
                        )}
                    </View>
                }
                ListEmptyComponent={!search ? (
                    <View style={styles.empty}>
                        <Text style={{ fontSize: 40 }}>💬</Text>
                        <Text style={styles.emptyText}>Chưa có cuộc trò chuyện nào</Text>
                        <Text style={styles.emptyHint}>Chọn người dùng phía trên để bắt đầu</Text>
                    </View>
                ) : null}
                renderItem={({ item }) => (
                    <TouchableOpacity
                        style={styles.convRow}
                        onPress={() => navigation.navigate('ChatRoom', {
                            conversationId: item.conversationId,
                            partnerId: item.partnerId,
                            partnerName: item.partnerName,
                        })}
                    >
                        <View style={[styles.avatar, { backgroundColor: roleColor(item.partnerRole) }]}>
                            <Text style={styles.avatarText}>{initials(item.partnerName)}</Text>
                        </View>
                        <View style={{ flex: 1 }}>
                            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                                <Text style={styles.convName}>{item.partnerName}</Text>
                                <Text style={styles.convTime}>{fmtTime(item.lastTime)}</Text>
                            </View>
                            <Text style={styles.convLast} numberOfLines={1}>{item.lastMessage}</Text>
                        </View>
                        {item.unreadCount > 0 && (
                            <View style={styles.unreadBadge}>
                                <Text style={styles.unreadText}>{item.unreadCount}</Text>
                            </View>
                        )}
                    </TouchableOpacity>
                )}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    loadCenter: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    header: {
        flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
        backgroundColor: '#FFFFFF', paddingHorizontal: 16,
        paddingTop: 56, paddingBottom: 14,
        borderBottomWidth: 1, borderBottomColor: '#E5E7EB',
    },
    backBtn: { fontSize: 22, color: APP_COLORS.primary, width: 36 },
    headerTitle: { fontSize: 18, fontFamily: FONTS.bold, color: APP_COLORS.text },

    searchBox: {
        flexDirection: 'row', alignItems: 'center', gap: 8,
        backgroundColor: '#FFFFFF', margin: 12, borderRadius: 12,
        paddingHorizontal: 14, paddingVertical: 10,
        borderWidth: 1, borderColor: '#E5E7EB',
    },
    searchIcon: { fontSize: 16 },
    searchInput: { flex: 1, fontSize: 14, color: APP_COLORS.text },
    clearBtn: { fontSize: 16, color: APP_COLORS.textMuted, padding: 2 },

    sectionLabel: { fontSize: 12, fontFamily: FONTS.bold, color: APP_COLORS.textMuted, paddingHorizontal: 16, marginBottom: 4, textTransform: 'uppercase', letterSpacing: 0.5 },

    userRow: {
        flexDirection: 'row', alignItems: 'center', gap: 12,
        backgroundColor: '#FFFFFF', paddingHorizontal: 16, paddingVertical: 12,
        borderBottomWidth: 0.5, borderBottomColor: '#F3F4F6',
    },
    avatar: { width: 44, height: 44, borderRadius: 22, justifyContent: 'center', alignItems: 'center' },
    avatarText: { color: '#FFFFFF', fontFamily: FONTS.bold, fontSize: 16 },
    userName: { fontSize: 14, fontFamily: FONTS.semiBold, color: APP_COLORS.text },
    userRole: { fontSize: 12, color: APP_COLORS.textMuted, marginTop: 1 },
    chatIcon: { fontSize: 18 },

    convRow: {
        flexDirection: 'row', alignItems: 'center', gap: 12,
        backgroundColor: '#FFFFFF', paddingHorizontal: 16, paddingVertical: 14,
        borderBottomWidth: 0.5, borderBottomColor: '#F3F4F6',
    },
    convName: { fontSize: 14, fontFamily: FONTS.bold, color: APP_COLORS.text },
    convTime: { fontSize: 11, color: APP_COLORS.textMuted },
    convLast: { fontSize: 13, color: APP_COLORS.textMuted, marginTop: 2 },
    unreadBadge: { backgroundColor: APP_COLORS.primary, borderRadius: 10, minWidth: 20, height: 20, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 5 },
    unreadText: { color: '#fff', fontSize: 11, fontFamily: FONTS.bold },

    empty: { alignItems: 'center', paddingTop: 40, gap: 8 },
    emptyText: { fontSize: 15, fontFamily: FONTS.semiBold, color: APP_COLORS.text },
    emptyHint: { fontSize: 13, color: APP_COLORS.textMuted },
});
