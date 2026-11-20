// src/screens/tenant/AIChatScreen.tsx
// Groq API + lưu lịch sử chat vào Firestore
// FIX: model llama-3.3-70b + inject dữ liệu thật vào system prompt

import React, { useState, useRef, useEffect } from 'react';
import {
    View, Text, TextInput, TouchableOpacity,
    FlatList, StyleSheet, ActivityIndicator,
    KeyboardAvoidingView, Platform,
} from 'react-native';
import {
    collection, addDoc, query, where,
    onSnapshot, serverTimestamp, limit,
    getDocs, doc, getDoc,
} from 'firebase/firestore';

import { db } from '../../config/firebase';
import { COLLECTIONS, APP_COLORS, FONTS } from '../../config/constants';
import { useAppSelector } from '../../store';

interface Message {
    id: string;
    role: 'user' | 'assistant';
    content: string;
    createdAt?: any;
}

const GROQ_API_KEY = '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';
const GROQ_MODEL = 'llama-3.1-8b-instant'; // ✅ Đổi sang model mạnh hơn

// ── Load dữ liệu thật của tenant ─────────────────────────
async function loadTenantContext(userId: string): Promise<string> {
    try {
        const lines: string[] = [];

        // 1. Thông tin tenant
        const tSnap = await getDocs(query(
            collection(db, COLLECTIONS.TENANTS),
            where('userId', '==', userId)
        ));
        let roomId = '';
        if (!tSnap.empty) {
            const t = tSnap.docs[0].data();
            lines.push(`Người thuê: ${t.fullName ?? 'Chưa cập nhật'}`);
            lines.push(`Số điện thoại: ${t.phone ?? 'Chưa cập nhật'}`);
            lines.push(`Nghề nghiệp: ${t.occupation ?? 'Chưa cập nhật'}`);
            lines.push(`Trạng thái: ${t.status === 'active' ? 'Đang thuê' : t.status}`);
            roomId = t.roomId ?? '';
        }

        // 2. Thông tin phòng
        if (roomId) {
            const rSnap = await getDoc(doc(db, COLLECTIONS.ROOMS, roomId));
            if (rSnap.exists()) {
                const r = rSnap.data();
                lines.push(`Phòng: ${r.roomNumber} - Tầng ${r.floor} - ${r.area}m²`);
                lines.push(`Giá thuê: ${Number(r.monthlyRent).toLocaleString('vi-VN')}₫/tháng`);
                lines.push(`Đặt cọc: ${Number(r.depositAmount).toLocaleString('vi-VN')}₫`);
                lines.push(`Chỉ số điện hiện tại: ${r.currentElectricReading ?? 0} kWh`);
                lines.push(`Chỉ số nước hiện tại: ${r.currentWaterReading ?? 0} m³`);
            }
        }

        // 3. Hợp đồng active
        const cSnap = await getDocs(query(
            collection(db, COLLECTIONS.CONTRACTS),
            where('tenantId', '==', userId),
            where('status', '==', 'active')
        ));
        if (!cSnap.empty) {
            const c = cSnap.docs[0].data();
            const start = c.startDate?.toDate?.()?.toLocaleDateString('vi-VN') ?? '---';
            const end = c.endDate?.toDate?.()?.toLocaleDateString('vi-VN') ?? '---';
            lines.push(`Hợp đồng: ${c.contractCode} (${start} → ${end})`);
            lines.push(`Giá điện theo HĐ: ${Number(c.electricPrice).toLocaleString('vi-VN')}₫/kWh`);
            lines.push(`Giá nước theo HĐ: ${Number(c.waterPrice).toLocaleString('vi-VN')}₫/m³`);
            lines.push(`Ngày đóng tiền: mùng ${c.paymentDueDay} hàng tháng`);
        }

        // 4. Hóa đơn gần nhất (3 tháng)
        const invSnap = await getDocs(query(
            collection(db, COLLECTIONS.INVOICES),
            where('tenantId', '==', userId),
            limit(3)
        ));
        if (!invSnap.empty) {
            const invoices = invSnap.docs
                .map(d => d.data())
                .sort((a, b) => b.month?.localeCompare?.(a.month) ?? 0);

            const latest = invoices[0];
            const statusMap: Record<string, string> = {
                unpaid: 'Chưa thanh toán',
                partial: 'Thanh toán một phần',
                paid: 'Đã thanh toán',
                overdue: 'Quá hạn',
            };
            lines.push(`--- Hóa đơn gần nhất ---`);
            lines.push(`Tháng: ${latest.month}`);
            lines.push(`Tiền thuê: ${Number(latest.rentAmount).toLocaleString('vi-VN')}₫`);
            lines.push(`Tiền điện: ${Number(latest.electricAmount).toLocaleString('vi-VN')}₫`);
            lines.push(`Tiền nước: ${Number(latest.waterAmount).toLocaleString('vi-VN')}₫`);
            lines.push(`Dịch vụ: ${Number(latest.serviceAmount).toLocaleString('vi-VN')}₫`);
            lines.push(`Tổng cộng: ${Number(latest.totalAmount).toLocaleString('vi-VN')}₫`);
            lines.push(`Đã đóng: ${Number(latest.paidAmount).toLocaleString('vi-VN')}₫`);
            lines.push(`Còn lại: ${Number(latest.remainingAmount).toLocaleString('vi-VN')}₫`);
            lines.push(`Trạng thái: ${statusMap[latest.status] ?? latest.status}`);

            if (invoices.length > 1) {
                lines.push(`--- Lịch sử 2 tháng trước ---`);
                invoices.slice(1).forEach(inv => {
                    lines.push(`Tháng ${inv.month}: ${Number(inv.totalAmount).toLocaleString('vi-VN')}₫ (${statusMap[inv.status] ?? inv.status})`);
                });
            }
        } else {
            lines.push(`Hóa đơn: Chưa có hóa đơn nào`);
        }

        // 5. Sự cố đang xử lý
        const incSnap = await getDocs(query(
            collection(db, COLLECTIONS.INCIDENTS),
            where('reportedBy', '==', userId),
            where('status', 'in', ['pending', 'in_progress', 'assigned'])
        ));
        if (!incSnap.empty) {
            lines.push(`--- Sự cố đang xử lý ---`);
            incSnap.docs.forEach(d => {
                const inc = d.data();
                const sevMap: Record<string, string> = { low: 'Thấp', medium: 'Trung bình', high: 'Cao', critical: 'Khẩn cấp' };
                const stMap: Record<string, string> = { pending: 'Chờ xử lý', assigned: 'Đã giao', in_progress: 'Đang sửa' };
                lines.push(`• ${inc.title} (Mức: ${sevMap[inc.severity] ?? inc.severity}, ${stMap[inc.status] ?? inc.status})`);
            });
        }

        return lines.join('\n');
    } catch (e) {
        console.error('loadTenantContext:', e);
        return '';
    }
}

// ── Build system prompt với dữ liệu thật ─────────────────
function buildSystemPrompt(ctx: string): string {
    return `Bạn là trợ lý AI thông minh của ứng dụng K-Home - Quản Lý Nhà Trọ.

THÔNG TIN THỰC TẾ CỦA NGƯỜI THUÊ ĐANG CHAT:
${ctx || 'Chưa tải được dữ liệu, hãy hướng dẫn người dùng liên hệ chủ nhà.'}

NGUYÊN TẮC TRẢ LỜI:
1. Luôn dùng dữ liệu thực tế trên để trả lời CỤ THỂ, không trả lời chung chung
2. Khi người dùng hỏi "hóa đơn tháng này gồm gì?" → liệt kê chi tiết từng khoản
3. Khi hỏi "tôi còn nợ bao nhiêu?" → dùng số tiền remainingAmount thực tế
4. Khi hỏi "hợp đồng tôi khi nào hết hạn?" → dùng ngày endDate thực tế
5. Trả lời thân thiện, rõ ràng, dùng emoji phù hợp (💡, 💰, 📋, 🔧...)
6. Nếu câu hỏi ngoài phạm vi nhà trọ → lịch sự từ chối và gợi ý đúng chủ đề
7. Vấn đề khẩn cấp → hướng dẫn liên hệ chủ nhà ngay

PHẠM VI HỖ TRỢ: hóa đơn, hợp đồng, thanh toán MoMo, sự cố, dịch vụ nhà trọ, nội quy.`;
}

// ── Gọi Groq API ──────────────────────────────────────────
async function callGroq(
    history: Message[],
    userText: string,
    systemPrompt: string
): Promise<string> {
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${GROQ_API_KEY}`,
        },
        body: JSON.stringify({
            model: GROQ_MODEL,
            messages: [
                { role: 'system', content: systemPrompt },
                ...history
                    .filter(m => m.id !== 'welcome')
                    .slice(-10)
                    .map(m => ({ role: m.role, content: m.content })),
                { role: 'user', content: userText },
            ],
            max_tokens: 1500,
            temperature: 0.6,
        }),
    });
    const data = await res.json();
    if (data.error) throw new Error(data.error.message ?? 'Groq API error');
    return data.choices?.[0]?.message?.content ?? 'Xin lỗi, không nhận được phản hồi.';
}

// ── MAIN SCREEN ───────────────────────────────────────────
export default function AIChatScreen({ navigation }: any) {
    const { user } = useAppSelector((s) => s.auth);
    const sessionId = `${user?.uid}_${new Date().toISOString().slice(0, 10)}`;

    const [messages, setMessages] = useState<Message[]>([]);
    const [input, setInput] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [loadingHistory, setLoadingHistory] = useState(true);
    const [systemPrompt, setSystemPrompt] = useState('');
    const [ctxLoaded, setCtxLoaded] = useState(false);
    const flatRef = useRef<FlatList>(null);

    // Load dữ liệu tenant → build system prompt
    useEffect(() => {
        if (!user?.uid || ctxLoaded) return;
        (async () => {
            const ctx = await loadTenantContext(user.uid);
            const prompt = buildSystemPrompt(ctx);
            setSystemPrompt(prompt);
            setCtxLoaded(true);
        })();
    }, [user?.uid]);

    // Load lịch sử chat
    useEffect(() => {
        if (!user?.uid) return;
        const q = query(
            collection(db, COLLECTIONS.AI_CHAT),
            where('userId', '==', user.uid),
            where('sessionId', '==', sessionId),
            limit(50)
        );
        const unsub = onSnapshot(q, (snap) => {
            const history = snap.docs
                .map(d => ({
                    id: d.id,
                    role: d.data().role as 'user' | 'assistant',
                    content: d.data().content,
                    createdAt: d.data().createdAt,
                }))
                .sort((a, b) =>
                    (a.createdAt?.toMillis?.() ?? 0) - (b.createdAt?.toMillis?.() ?? 0)
                );

            if (history.length === 0) {
                setMessages([{
                    id: 'welcome', role: 'assistant',
                    content: '👋 Xin chào! Tôi là trợ lý AI của K-Home.\n\nTôi có thể giúp bạn:\n💰 Giải thích chi tiết hóa đơn\n📋 Thông tin hợp đồng\n🔧 Hỗ trợ báo sự cố\n📱 Hướng dẫn thanh toán MoMo\n\nBạn cần hỏi gì không?',
                }]);
            } else {
                setMessages(history);
            }
            setLoadingHistory(false);
            setTimeout(() => flatRef.current?.scrollToEnd({ animated: false }), 100);
        }, err => {
            console.error('Load AI chat:', err.message);
            setLoadingHistory(false);
        });
        return () => unsub();
    }, [user?.uid]);

    const sendMessage = async () => {
        const text = input.trim();
        if (!text || isLoading) return;
        setInput('');
        setIsLoading(true);

        try {
            await addDoc(collection(db, COLLECTIONS.AI_CHAT), {
                sessionId, userId: user!.uid,
                role: 'user', content: text,
                model: GROQ_MODEL, createdAt: serverTimestamp(),
            });
        } catch (e) { console.error('Save user msg:', e); }

        try {
            const prompt = systemPrompt || buildSystemPrompt('');
            const reply = await callGroq(messages, text, prompt);
            await addDoc(collection(db, COLLECTIONS.AI_CHAT), {
                sessionId, userId: user!.uid,
                role: 'assistant', content: reply,
                model: GROQ_MODEL, createdAt: serverTimestamp(),
            });
        } catch (err: any) {
            await addDoc(collection(db, COLLECTIONS.AI_CHAT), {
                sessionId, userId: user!.uid,
                role: 'assistant',
                content: `❌ Xin lỗi, có lỗi xảy ra: ${err.message ?? 'Vui lòng thử lại sau.'}`,
                model: GROQ_MODEL, isError: true, createdAt: serverTimestamp(),
            });
        } finally {
            setIsLoading(false);
            setTimeout(() => flatRef.current?.scrollToEnd({ animated: true }), 200);
        }
    };

    // Quick questions
    const QUICK_Q = [
        '💰 Hóa đơn tháng này bao nhiêu?',
        '📋 Hợp đồng tôi còn mấy ngày?',
        '⚡ Tiền điện tháng này tính thế nào?',
        '🔧 Sự cố của tôi đang xử lý chưa?',
    ];

    const renderItem = ({ item }: { item: Message }) => {
        const isUser = item.role === 'user';
        return (
            <View style={[s.msgRow, isUser ? s.msgRowUser : s.msgRowAI]}>
                {!isUser && (
                    <View style={s.aiAvatar}>
                        <Text style={{ fontSize: 16 }}>🤖</Text>
                    </View>
                )}
                <View style={[s.bubble, isUser ? s.bubbleUser : s.bubbleAI]}>
                    <Text style={[s.bubbleText, isUser && { color: '#FFFFFF' }]}>
                        {item.content}
                    </Text>
                </View>
            </View>
        );
    };

    if (loadingHistory) return (
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#F4F6FB' }}>
            <ActivityIndicator size="large" color={APP_COLORS.primary} />
            <Text style={{ color: APP_COLORS.textMuted, marginTop: 8, fontFamily: FONTS.regular }}>Đang tải...</Text>
        </View>
    );

    const showQuickQ = messages.length <= 1;

    return (
        <KeyboardAvoidingView
            style={{ flex: 1, backgroundColor: '#F4F6FB' }}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
            {/* Header */}
            <View style={s.header}>
                <TouchableOpacity onPress={() => navigation.goBack()}>
                    <Text style={s.backBtn}>←</Text>
                </TouchableOpacity>
                <View style={s.headerCenter}>
                    <Text style={s.headerTitle}>🤖 Trợ lý AI</Text>
                    <Text style={s.headerSub}>
                        {ctxLoaded ? 'Đã tải dữ liệu phòng của bạn ✓' : 'Đang tải dữ liệu...'}
                    </Text>
                </View>
                <View style={{ width: 36 }} />
            </View>

            <FlatList
                ref={flatRef}
                data={messages}
                keyExtractor={m => m.id}
                renderItem={renderItem}
                contentContainerStyle={s.list}
                showsVerticalScrollIndicator={false}
                onContentSizeChange={() => flatRef.current?.scrollToEnd({ animated: false })}
                ListFooterComponent={
                    showQuickQ ? (
                        <View style={s.quickWrap}>
                            <Text style={s.quickLabel}>Gợi ý câu hỏi:</Text>
                            {QUICK_Q.map(q => (
                                <TouchableOpacity
                                    key={q}
                                    style={s.quickBtn}
                                    onPress={() => {
                                        setInput(q.replace(/^[^\s]+\s/, ''));
                                    }}
                                >
                                    <Text style={s.quickBtnText}>{q}</Text>
                                </TouchableOpacity>
                            ))}
                        </View>
                    ) : null
                }
            />

            {isLoading && (
                <View style={s.typingRow}>
                    <View style={s.aiAvatar}>
                        <Text style={{ fontSize: 16 }}>🤖</Text>
                    </View>
                    <View style={s.typingBubble}>
                        <ActivityIndicator size="small" color={APP_COLORS.primary} />
                        <Text style={s.typingText}>Đang phân tích...</Text>
                    </View>
                </View>
            )}

            <View style={s.inputRow}>
                <TextInput
                    style={s.input}
                    value={input}
                    onChangeText={setInput}
                    placeholder="Nhập câu hỏi..."
                    placeholderTextColor={APP_COLORS.textMuted}
                    multiline
                    maxLength={500}
                    onSubmitEditing={sendMessage}
                />
                <TouchableOpacity
                    style={[s.sendBtn, (!input.trim() || isLoading) && s.sendBtnOff]}
                    onPress={sendMessage}
                    disabled={!input.trim() || isLoading}
                >
                    <Text style={s.sendIcon}>➤</Text>
                </TouchableOpacity>
            </View>
        </KeyboardAvoidingView>
    );
}

const s = StyleSheet.create({
    header: {
        flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
        backgroundColor: APP_COLORS.primary,
        paddingHorizontal: 16, paddingTop: 56, paddingBottom: 14,
    },
    backBtn: { fontSize: 22, color: '#FFFFFF', width: 36 },
    headerCenter: { flex: 1, alignItems: 'center' },
    headerTitle: { fontSize: 17, fontFamily: FONTS.bold, color: '#FFFFFF' },
    headerSub: { fontSize: 11, fontFamily: FONTS.regular, color: 'rgba(255,255,255,0.85)', marginTop: 2 },

    list: { padding: 16, gap: 12, paddingBottom: 8 },
    msgRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
    msgRowUser: { justifyContent: 'flex-end' },
    msgRowAI: { justifyContent: 'flex-start' },
    aiAvatar: {
        width: 32, height: 32, borderRadius: 16,
        backgroundColor: APP_COLORS.primaryLight,
        justifyContent: 'center', alignItems: 'center', flexShrink: 0,
    },
    bubble: { maxWidth: '78%', borderRadius: 16, padding: 12 },
    bubbleUser: { backgroundColor: APP_COLORS.primary, borderBottomRightRadius: 4 },
    bubbleAI: { backgroundColor: '#FFFFFF', borderBottomLeftRadius: 4, elevation: 1, borderWidth: 1, borderColor: '#E8ECF4' },
    bubbleText: { fontSize: 14, lineHeight: 22, color: APP_COLORS.text, fontFamily: FONTS.regular },

    quickWrap: { marginTop: 16, gap: 8 },
    quickLabel: { fontSize: 12, color: APP_COLORS.textMuted, fontFamily: FONTS.medium, marginBottom: 4 },
    quickBtn: {
        backgroundColor: '#FFFFFF', borderRadius: 20,
        paddingHorizontal: 14, paddingVertical: 9,
        borderWidth: 1, borderColor: '#BFDBFE',
    },
    quickBtnText: { fontSize: 13, color: APP_COLORS.primary, fontFamily: FONTS.medium },

    typingRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, marginBottom: 8 },
    typingBubble: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#FFFFFF', borderRadius: 16, padding: 12, elevation: 1 },
    typingText: { fontSize: 13, color: APP_COLORS.textMuted, fontFamily: FONTS.regular },

    inputRow: {
        flexDirection: 'row', alignItems: 'flex-end', gap: 10,
        backgroundColor: '#FFFFFF', padding: 12,
        borderTopWidth: 1, borderTopColor: '#E5E7EB',
    },
    input: {
        flex: 1, backgroundColor: '#F4F6FB', borderRadius: 20,
        paddingHorizontal: 16, paddingVertical: 10,
        fontSize: 15, color: APP_COLORS.text,
        borderWidth: 1, borderColor: '#DDE3EE', maxHeight: 100,
        fontFamily: FONTS.regular,
    },
    sendBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: APP_COLORS.primary, justifyContent: 'center', alignItems: 'center' },
    sendBtnOff: { backgroundColor: '#D1D5DB' },
    sendIcon: { color: '#FFFFFF', fontSize: 16 },
});
