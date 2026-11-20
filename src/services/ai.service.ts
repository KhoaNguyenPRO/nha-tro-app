// src/services/ai.service.ts
// Dùng Groq API (miễn phí, không expire)

import {
    collection, addDoc, query, where,
    onSnapshot, serverTimestamp, Unsubscribe, limit,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { COLLECTIONS } from '../config/constants';
import { AiChatMessage } from '../types';

const GROQ_API_KEY = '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';
const GROQ_MODEL = 'llama-3.1-8b-instant';

const SYSTEM_PROMPT = `Bạn là trợ lý AI của ứng dụng Quản Lý Nhà Trọ.
Nhiệm vụ hỗ trợ người thuê với:
1. Giải thích hóa đơn điện nước, cách tính tiền
2. Hướng dẫn quy trình thanh toán qua MoMo
3. Hỗ trợ báo sự cố, hỏng hóc trong phòng
4. Giải đáp thắc mắc về hợp đồng thuê phòng
5. Thông tin về nội quy nhà trọ
Trả lời ngắn gọn, thân thiện bằng tiếng Việt.
Nếu vấn đề nghiêm trọng, hướng dẫn báo ngay cho quản lý.`;

async function callGroq(
    messages: { role: 'user' | 'assistant'; content: string }[],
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
                { role: 'system', content: SYSTEM_PROMPT },
                ...messages,
            ],
            max_tokens: 1024,
            temperature: 0.7,
        }),
    });

    const data = await res.json();
    if (data.error) throw new Error(data.error.message ?? 'Groq API error');
    return data.choices?.[0]?.message?.content ?? 'Không nhận được phản hồi.';
}

// ── Subscribe chat realtime ────────────────────────────────
export function subscribeAiChat(
    userId: string,
    sessionId: string,
    callback: (messages: AiChatMessage[]) => void
): Unsubscribe {
    const q = query(
        collection(db, COLLECTIONS.AI_CHAT),
        where('userId', '==', userId),
        where('sessionId', '==', sessionId),
        limit(50)
    );
    return onSnapshot(
        q,
        (snap) => {
            const data = snap.docs
                .map((d) => ({ chatId: d.id, ...d.data() } as AiChatMessage))
                .sort((a, b) => {
                    const tA = (a as any).createdAt?.toMillis?.() ?? 0;
                    const tB = (b as any).createdAt?.toMillis?.() ?? 0;
                    return tA - tB;
                });
            callback(data);
        },
        (err) => { console.error('subscribeAiChat:', err.message); callback([]); }
    );
}

// ── Gửi tin nhắn ──────────────────────────────────────────
export async function sendAiMessage(params: {
    userId: string;
    sessionId: string;
    userText: string;
    history: AiChatMessage[];
}): Promise<string> {
    const { userId, sessionId, userText, history } = params;

    await addDoc(collection(db, COLLECTIONS.AI_CHAT), {
        sessionId, userId, role: 'user', content: userText,
        model: GROQ_MODEL,
        inputTokens: 0, outputTokens: 0, totalTokens: 0,
        responseTimeMs: 0, isError: false, errorMessage: '',
        createdAt: serverTimestamp(),
    });

    const contextMessages = history.slice(-10).map((m) => ({
        role: m.role as 'user' | 'assistant',
        content: m.content,
    }));
    contextMessages.push({ role: 'user', content: userText });

    const t0 = Date.now();
    let aiText = '', isError = false, errorMsg = '';

    try {
        aiText = await callGroq(contextMessages);
    } catch (e: any) {
        isError = true;
        errorMsg = e.message;
        aiText = 'Xin lỗi, tôi đang gặp sự cố kỹ thuật. Vui lòng thử lại sau hoặc liên hệ trực tiếp với quản lý.';
    }

    await addDoc(collection(db, COLLECTIONS.AI_CHAT), {
        sessionId, userId, role: 'assistant', content: aiText,
        model: GROQ_MODEL,
        inputTokens: 0, outputTokens: 0, totalTokens: 0,
        responseTimeMs: Date.now() - t0,
        isError, errorMessage: errorMsg,
        createdAt: serverTimestamp(),
    });

    return aiText;
}