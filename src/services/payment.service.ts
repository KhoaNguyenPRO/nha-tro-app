import { Linking } from 'react-native';
import CryptoJS from 'crypto-js';          // npm install crypto-js
import {
    collection, addDoc, updateDoc, doc, serverTimestamp,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { COLLECTIONS } from '../config/constants';
import { updateInvoicePayment } from './invoice.service';

const MOMO_CONFIG = {
    partnerCode: process.env.EXPO_PUBLIC_MOMO_PARTNER_CODE!,
    accessKey: process.env.EXPO_PUBLIC_MOMO_ACCESS_KEY!,
    secretKey: process.env.EXPO_PUBLIC_MOMO_SECRET_KEY!,
    // Endpoint sandbox: https://test-payment.momo.vn/v2/gateway/api/create
    // Endpoint production: https://payment.momo.vn/v2/gateway/api/create
    endpoint: 'https://test-payment.momo.vn/v2/gateway/api/create',
    // Deep link app scheme của bạn (cấu hình trong app.json)
    redirectUrl: 'nhatroapp://payment-result',
    ipnUrl: 'https://your-backend.com/momo-ipn', // Cloud Function IPN
};

export interface MomoPaymentResult {
    payUrl: string;
    deeplink: string;
    qrCodeUrl: string;
    orderId: string;
    requestId: string;
}

// Tạo giao dịch MoMo và mở app MoMo
export async function createMomoPayment(params: {
    invoiceId: string;
    tenantId: string;
    amount: number;
    orderInfo: string;    // "Thanh toan tien phong thang 2025-06"
}): Promise<MomoPaymentResult> {
    const { invoiceId, tenantId, amount, orderInfo } = params;

    const orderId = `NTR-${invoiceId.slice(-8)}-${Date.now()}`;
    const requestId = `REQ-${Date.now()}`;

    // ─── Tạo chữ ký HMAC-SHA256 ─────────────────────────────
    const rawSignature = [
        `accessKey=${MOMO_CONFIG.accessKey}`,
        `amount=${amount}`,
        `extraData=`,
        `ipnUrl=${MOMO_CONFIG.ipnUrl}`,
        `orderId=${orderId}`,
        `orderInfo=${orderInfo}`,
        `partnerCode=${MOMO_CONFIG.partnerCode}`,
        `redirectUrl=${MOMO_CONFIG.redirectUrl}`,
        `requestId=${requestId}`,
        `requestType=payWithMethod`,
    ].join('&');

    const signature = CryptoJS.HmacSHA256(rawSignature, MOMO_CONFIG.secretKey).toString();

    const body = {
        partnerCode: MOMO_CONFIG.partnerCode,
        partnerName: 'Nhà Trọ App',
        storeId: 'NhaTroApp01',
        requestId,
        amount,
        orderId,
        orderInfo,
        redirectUrl: MOMO_CONFIG.redirectUrl,
        ipnUrl: MOMO_CONFIG.ipnUrl,
        lang: 'vi',
        requestType: 'payWithMethod',
        autoCapture: true,
        extraData: '',
        signature,
    };

    // ─── Gọi MoMo API ──────────────────────────────────────
    const res = await fetch(MOMO_CONFIG.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
    });
    const data = await res.json();

    if (data.resultCode !== 0) {
        throw new Error(`MoMo lỗi: ${data.message}`);
    }

    // ─── Lưu giao dịch vào Firestore ─────────────────────
    const txnRef = await addDoc(collection(db, COLLECTIONS.MOMO_TRANSACTIONS), {
        paymentId: '',
        invoiceId,
        tenantId,
        partnerCode: MOMO_CONFIG.partnerCode,
        orderId,
        requestId,
        amount,
        orderInfo,
        redirectUrl: MOMO_CONFIG.redirectUrl,
        ipnUrl: MOMO_CONFIG.ipnUrl,
        requestType: 'payWithMethod',
        payUrl: data.payUrl,
        deeplink: data.deeplink,
        qrCodeUrl: data.qrCodeUrl ?? '',
        signature,
        resultCode: data.resultCode,
        message: data.message,
        transId: '',
        status: 'pending',
        expireTime: null,
        rawRequest: JSON.stringify(body),
        rawResponse: JSON.stringify(data),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
    });

    // Lưu payment record
    const payRef = await addDoc(collection(db, COLLECTIONS.PAYMENTS), {
        invoiceId,
        tenantId,
        roomId: '',
        buildingId: '',
        amount,
        method: 'momo',
        momoOrderId: orderId,
        momoTransactionId: '',
        momoMessage: orderInfo,
        momoSignature: signature,
        bankRef: '',
        status: 'pending',
        paidAt: null,
        confirmedBy: '',
        receiptUrl: '',
        note: '',
        createdAt: serverTimestamp(),
    });

    // Gắn paymentId vào txn
    await updateDoc(txnRef, { paymentId: payRef.id });

    return {
        payUrl: data.payUrl,
        deeplink: data.deeplink,
        qrCodeUrl: data.qrCodeUrl ?? '',
        orderId,
        requestId,
    };
}

// Mở app MoMo để thanh toán
export async function openMomoApp(deeplink: string, payUrl: string): Promise<void> {
    const canOpen = await Linking.canOpenURL(deeplink);
    if (canOpen) {
        await Linking.openURL(deeplink);    // Mở app MoMo nếu đã cài
    } else {
        await Linking.openURL(payUrl);      // Fallback: mở trình duyệt
    }
}

// Xác nhận thanh toán sau khi MoMo callback (gọi từ IPN hoặc deep link result)
export async function confirmMomoPayment(params: {
    orderId: string;
    transId: string;
    resultCode: number;
    amount: number;
    invoiceId: string;
    totalAmount: number;
}): Promise<void> {
    const { orderId, transId, resultCode, amount, invoiceId, totalAmount } = params;
    const isSuccess = resultCode === 0;

    // Cập nhật trạng thái MoMo transaction
    const txnQuery = collection(db, COLLECTIONS.MOMO_TRANSACTIONS);
    // (tìm theo orderId rồi update)

    if (isSuccess) {
        // Cập nhật hóa đơn
        await updateInvoicePayment(invoiceId, amount, totalAmount);
    }
}