// src/screens/chat/ChatRoomScreen.tsx

import React, { useEffect, useState, useRef } from 'react';
import {
    View, Text, TextInput, TouchableOpacity, StyleSheet,
    FlatList, KeyboardAvoidingView, Platform,
    ActivityIndicator, Alert,
} from 'react-native';
import {
    collection, query, where, onSnapshot,
    addDoc, updateDoc, doc, serverTimestamp, limit,
} from 'firebase/firestore';
import { format } from 'date-fns';
import { vi } from 'date-fns/locale';

import { db } from '../../config/firebase';
import { APP_COLORS, FONTS } from '../../config/constants';
import { useAppSelector } from '../../store';

interface ChatMessage {
    msgId: string;
    conversationId: string;
    senderId: string;
    receiverId: string;
    senderName: string;
    text: string;
    mediaUrl: string;
    mediaType: 'image' | 'file' | 'none';
    isRead: boolean;
    readAt: any | null;
    isDeleted: boolean;
    replyToMsgId: string | null;
    createdAt: any;
}

export default function ChatRoomScreen({ navigation, route }: any) {
    const { conversationId, partnerId, partnerName } = route.params;
    const { user } = useAppSelector((s) => s.auth);

    const [messages, setMessages] = useState<ChatMessage[]>([]);
    const [text, setText] = useState('');
    const [isLoading, setIsLoading] = useState(true);
    const [isSending, setIsSending] = useState(false);
    const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
    const flatListRef = useRef<FlatList>(null);

    useEffect(() => {
        const q = query(
            collection(db, 'chat_messages'),
            where('conversationId', '==', conversationId),
            limit(100)
        );

        const unsub = onSnapshot(q, (snap) => {
            const data = snap.docs
                .map((d) => ({ msgId: d.id, ...d.data() } as ChatMessage))
                .sort((a, b) => {
                    const tA = a.createdAt?.toMillis?.() ?? 0;
                    const tB = b.createdAt?.toMillis?.() ?? 0;
                    return tA - tB;
                });
            setMessages(data);
            setIsLoading(false);

            // Đánh dấu đã đọc
            snap.docs.forEach((d) => {
                const msg = d.data();
                if (msg.receiverId === user!.uid && !msg.isRead) {
                    updateDoc(doc(db, 'chat_messages', d.id), {
                        isRead: true, readAt: serverTimestamp(),
                    }).catch(() => { });
                }
            });

            // Scroll xuống cuối
            setTimeout(() => flatListRef.current?.scrollToEnd({ animated: false }), 100);
        }, (err) => { console.error(err); setIsLoading(false); });

        return () => unsub();
    }, [conversationId]);

    const sendMessage = async () => {
        if (!text.trim()) return;
        const msgText = text.trim();
        setText('');
        setIsSending(true);

        try {
            await addDoc(collection(db, 'chat_messages'), {
                conversationId,
                senderId: user!.uid,
                receiverId: partnerId,
                senderName: user!.displayName ?? 'Admin',
                text: msgText,
                mediaUrl: '',
                mediaType: 'none',
                isRead: false,
                readAt: null,
                isDeleted: false,
                replyToMsgId: replyTo?.msgId ?? null,
                createdAt: serverTimestamp(),
            });
            setReplyTo(null);
            setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 200);
        } catch (e: any) {
            Alert.alert('Lỗi', e.message);
            setText(msgText);
        } finally {
            setIsSending(false);
        }
    };

    const deleteMessage = (msg: ChatMessage) => {
        if (msg.senderId !== user!.uid) return;
        Alert.alert('Xóa tin nhắn', 'Xóa tin nhắn này?', [
            { text: 'Hủy', style: 'cancel' },
            {
                text: 'Xóa', style: 'destructive',
                onPress: () => updateDoc(doc(db, 'chat_messages', msg.msgId), { isDeleted: true }),
            },
        ]);
    };

    const fmtTime = (ts: any) => {
        try { return format(ts?.toDate?.() ?? new Date(ts), 'HH:mm', { locale: vi }); }
        catch { return ''; }
    };

    const fmtDate = (ts: any) => {
        try { return format(ts?.toDate?.() ?? new Date(ts), 'EEEE, dd/MM/yyyy', { locale: vi }); }
        catch { return ''; }
    };

    // Nhóm tin nhắn theo ngày
    const groupedMessages = () => {
        const groups: { date: string; messages: ChatMessage[] }[] = [];
        messages.forEach((msg) => {
            const dateStr = fmtDate(msg.createdAt);
            const last = groups[groups.length - 1];
            if (!last || last.date !== dateStr) groups.push({ date: dateStr, messages: [msg] });
            else last.messages.push(msg);
        });
        return groups;
    };

    const renderMessage = (msg: ChatMessage, prevMsg?: ChatMessage) => {
        const isMine = msg.senderId === user!.uid;
        const showAvatar = !prevMsg || prevMsg.senderId !== msg.senderId;
        const initials = (msg.senderName ?? '?').split(' ').slice(-2).map((w) => w[0]?.toUpperCase()).join('');

        const replyMsg = msg.replyToMsgId
            ? messages.find((m) => m.msgId === msg.replyToMsgId)
            : null;

        return (
            <TouchableOpacity
                key={msg.msgId}
                activeOpacity={0.85}
                onLongPress={() => {
                    if (isMine) deleteMessage(msg);
                    else setReplyTo(msg);
                }}
                onPress={() => !isMine && setReplyTo(msg)}
            >
                <View style={[styles.msgRow, isMine && styles.msgRowMine]}>
                    {/* Avatar (chỉ hiện khi đổi người) */}
                    {!isMine && (
                        <View style={[styles.msgAvatar, !showAvatar && { opacity: 0 }]}>
                            <Text style={styles.msgAvatarText}>{initials}</Text>
                        </View>
                    )}

                    <View style={[styles.bubble, isMine ? styles.bubbleMine : styles.bubbleTheirs]}>
                        {/* Tên người gửi (chỉ hiện khi đổi người và không phải mình) */}
                        {!isMine && showAvatar && (
                            <Text style={styles.senderName}>{msg.senderName}</Text>
                        )}

                        {/* Reply preview */}
                        {replyMsg && (
                            <View style={styles.replyPreview}>
                                <Text style={styles.replyLine} numberOfLines={1}>
                                    ↩ {replyMsg.isDeleted ? 'Tin nhắn đã xóa' : replyMsg.text}
                                </Text>
                            </View>
                        )}

                        {/* Nội dung */}
                        {msg.isDeleted ? (
                            <Text style={styles.deletedText}>🗑️ Tin nhắn đã xóa</Text>
                        ) : (
                            <Text style={[styles.msgText, isMine && styles.msgTextMine]}>
                                {msg.text}
                            </Text>
                        )}

                        {/* Thời gian + đã đọc */}
                        <View style={styles.msgMeta}>
                            <Text style={[styles.msgTime, isMine && styles.msgTimeMine]}>
                                {fmtTime(msg.createdAt)}
                            </Text>
                            {isMine && (
                                <Text style={styles.readStatus}>
                                    {msg.isRead ? '✓✓' : '✓'}
                                </Text>
                            )}
                        </View>
                    </View>
                </View>
            </TouchableOpacity>
        );
    };

    const groups = groupedMessages();

    return (
        <KeyboardAvoidingView
            style={{ flex: 1, backgroundColor: '#F0F4FF' }}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 0}
        >
            {/* Header */}
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()}>
                    <Text style={styles.backBtn}>←</Text>
                </TouchableOpacity>
                <View style={{ flex: 1, alignItems: 'center' }}>
                    <Text style={styles.headerName}>{partnerName}</Text>
                    <Text style={styles.headerStatus}>● Online</Text>
                </View>
                <View style={{ width: 36 }} />
            </View>

            {/* Messages */}
            {isLoading ? (
                <View style={styles.loadCenter}>
                    <ActivityIndicator color={APP_COLORS.primary} />
                </View>
            ) : (
                <FlatList
                    ref={flatListRef}
                    data={groups}
                    keyExtractor={(g) => g.date}
                    contentContainerStyle={styles.msgList}
                    showsVerticalScrollIndicator={false}
                    renderItem={({ item: group }) => (
                        <View>
                            {/* Date separator */}
                            <View style={styles.dateSep}>
                                <Text style={styles.dateSepText}>{group.date}</Text>
                            </View>
                            {group.messages.map((msg: ChatMessage, i: number) =>
                                renderMessage(msg, group.messages[i - 1])
                            )}
                        </View>
                    )}
                    onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: false })}
                />
            )}

            {/* Reply indicator */}
            {replyTo && (
                <View style={styles.replyBar}>
                    <Text style={styles.replyBarText} numberOfLines={1}>
                        ↩ Trả lời: {replyTo.isDeleted ? 'Tin nhắn đã xóa' : replyTo.text}
                    </Text>
                    <TouchableOpacity onPress={() => setReplyTo(null)}>
                        <Text style={styles.replyBarClose}>✕</Text>
                    </TouchableOpacity>
                </View>
            )}

            {/* Input */}
            <View style={styles.inputBar}>
                <TextInput
                    style={styles.input}
                    value={text}
                    onChangeText={setText}
                    placeholder="Nhập tin nhắn..."
                    placeholderTextColor={APP_COLORS.textMuted}
                    multiline
                    maxLength={1000}
                />
                <TouchableOpacity
                    style={[styles.sendBtn, (!text.trim() || isSending) && styles.sendBtnOff]}
                    onPress={sendMessage}
                    disabled={!text.trim() || isSending}
                >
                    {isSending
                        ? <ActivityIndicator size="small" color="#fff" />
                        : <Text style={styles.sendIcon}>➤</Text>
                    }
                </TouchableOpacity>
            </View>
        </KeyboardAvoidingView>
    );
}

const styles = StyleSheet.create({
    loadCenter: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    header: {
        flexDirection: 'row', alignItems: 'center',
        backgroundColor: APP_COLORS.primary,
        paddingHorizontal: 12, paddingTop: 56, paddingBottom: 14,
        gap: 8,
    },
    backBtn: { fontSize: 22, color: '#FFFFFF', width: 36 },
    headerName: { fontSize: 15, fontFamily: FONTS.bold, color: '#FFFFFF' },
    headerStatus: { fontSize: 11, color: 'rgba(255,255,255,0.8)', marginTop: 1 },

    msgList: { padding: 12, paddingBottom: 8 },

    dateSep: { alignItems: 'center', marginVertical: 12 },
    dateSepText: { fontSize: 11, color: APP_COLORS.textMuted, backgroundColor: 'rgba(0,0,0,0.06)', paddingHorizontal: 12, paddingVertical: 4, borderRadius: 10 },

    msgRow: { flexDirection: 'row', alignItems: 'flex-end', marginBottom: 4, gap: 6 },
    msgRowMine: { flexDirection: 'row-reverse' },

    msgAvatar: { width: 30, height: 30, borderRadius: 15, backgroundColor: APP_COLORS.primary, justifyContent: 'center', alignItems: 'center' },
    msgAvatarText: { color: '#fff', fontSize: 12, fontFamily: FONTS.bold },

    bubble: {
        maxWidth: '75%', borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8,
        elevation: 1,
    },
    bubbleMine: { backgroundColor: APP_COLORS.primary, borderBottomRightRadius: 4 },
    bubbleTheirs: { backgroundColor: '#FFFFFF', borderBottomLeftRadius: 4 },

    senderName: { fontSize: 11, fontFamily: FONTS.bold, color: APP_COLORS.primary, marginBottom: 3 },

    replyPreview: {
        backgroundColor: 'rgba(0,0,0,0.08)', borderRadius: 6,
        paddingHorizontal: 8, paddingVertical: 4, marginBottom: 6,
        borderLeftWidth: 2, borderLeftColor: 'rgba(255,255,255,0.5)',
    },
    replyLine: { fontSize: 11, color: 'rgba(0,0,0,0.5)' },

    deletedText: { fontSize: 13, color: APP_COLORS.textMuted, fontStyle: 'italic' },
    msgText: { fontSize: 14, color: APP_COLORS.text, lineHeight: 20 },
    msgTextMine: { color: '#FFFFFF' },

    msgMeta: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 3, justifyContent: 'flex-end' },
    msgTime: { fontSize: 10, color: APP_COLORS.textMuted },
    msgTimeMine: { color: 'rgba(255,255,255,0.7)' },
    readStatus: { fontSize: 11, color: 'rgba(255,255,255,0.8)' },

    replyBar: {
        flexDirection: 'row', alignItems: 'center', gap: 8,
        backgroundColor: '#EFF6FF', paddingHorizontal: 16, paddingVertical: 8,
        borderTopWidth: 1, borderTopColor: '#BFDBFE',
    },
    replyBarText: { flex: 1, fontSize: 12, color: APP_COLORS.primary },
    replyBarClose: { fontSize: 16, color: APP_COLORS.textMuted },

    inputBar: {
        flexDirection: 'row', alignItems: 'flex-end', gap: 8,
        backgroundColor: '#FFFFFF', paddingHorizontal: 12, paddingVertical: 10,
        borderTopWidth: 1, borderTopColor: '#E5E7EB',
    },
    input: {
        flex: 1, backgroundColor: '#F9FAFB', borderRadius: 20,
        paddingHorizontal: 14, paddingVertical: 10,
        fontSize: 14, color: APP_COLORS.text,
        maxHeight: 100, borderWidth: 1, borderColor: '#E5E7EB',
    },
    sendBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: APP_COLORS.primary, justifyContent: 'center', alignItems: 'center' },
    sendBtnOff: { backgroundColor: '#D1D5DB' },
    sendIcon: { color: '#FFFFFF', fontSize: 16, marginLeft: 2 },
});
