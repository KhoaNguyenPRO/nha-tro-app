// functions/src/index.ts
// Firebase Cloud Functions — Nhà Trọ App

import * as functions from 'firebase-functions';
import * as admin from 'firebase-admin';
import * as crypto from 'crypto';

admin.initializeApp();
const db = admin.firestore();

// ─────────────────────────────────────────────────────────
// FUNCTION 1: MoMo IPN Callback
// FIX: bỏ type annotation thủ công, dùng Request/Response của Firebase
// ─────────────────────────────────────────────────────────
export const momoIPN = functions.https.onRequest(async (req, res) => {
    if (req.method !== 'POST') {
        res.status(405).send('Method Not Allowed');
        return;
    }

    try {
        const {
            partnerCode, orderId, requestId, amount,
            orderInfo, orderType, transId, resultCode,
            message, payType, responseTime, extraData, signature,
        } = req.body;

        // Xác thực chữ ký HMAC-SHA256
        const secretKey = functions.config().momo?.secret_key ?? '';
        const rawSignature = [
            `accessKey=${functions.config().momo?.access_key ?? ''}`,
            `amount=${amount}`,
            `extraData=${extraData}`,
            `message=${message}`,
            `orderId=${orderId}`,
            `orderInfo=${orderInfo}`,
            `orderType=${orderType}`,
            `partnerCode=${partnerCode}`,
            `payType=${payType}`,
            `requestId=${requestId}`,
            `responseTime=${responseTime}`,
            `resultCode=${resultCode}`,
            `transId=${transId}`,
        ].join('&');

        const expectedSig = crypto
            .createHmac('sha256', secretKey)
            .update(rawSignature)
            .digest('hex');

        if (signature !== expectedSig) {
            functions.logger.error('MoMo IPN: Chữ ký không hợp lệ', { orderId });
            res.status(400).json({ message: 'Invalid signature' });
            return;
        }

        // Tìm giao dịch MoMo
        const txnQuery = await db
            .collection('momo_transactions')
            .where('orderId', '==', orderId)
            .limit(1)
            .get();

        if (txnQuery.empty) {
            functions.logger.warn('MoMo IPN: Không tìm thấy giao dịch', { orderId });
            res.status(200).json({ message: 'OK' });
            return;
        }

        const txnDoc = txnQuery.docs[0];
        const txnData = txnDoc.data();
        const isSuccess = resultCode === 0;

        // Cập nhật trạng thái giao dịch
        await txnDoc.ref.update({
            status: isSuccess ? 'success' : 'failed',
            resultCode,
            message,
            transId: String(transId),
            rawResponse: JSON.stringify(req.body),
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        });

        if (isSuccess) {
            const invoiceId = txnData.invoiceId;
            const invoiceSnap = await db.collection('invoices').doc(invoiceId).get();

            if (invoiceSnap.exists) {
                const invoice = invoiceSnap.data()!;
                const newPaid = (invoice.paidAmount ?? 0) + amount;
                const remaining = invoice.totalAmount - newPaid;
                const status = remaining <= 0 ? 'paid'
                    : newPaid > 0 ? 'partial' : 'unpaid';

                await invoiceSnap.ref.update({
                    paidAmount: newPaid,
                    remainingAmount: Math.max(0, remaining),
                    status,
                    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
                });

                await db.collection('payments').add({
                    invoiceId,
                    tenantId: invoice.tenantId,
                    roomId: invoice.roomId,
                    buildingId: invoice.buildingId,
                    amount,
                    method: 'momo',
                    momoOrderId: orderId,
                    momoTransactionId: String(transId),
                    momoMessage: message,
                    momoSignature: signature,
                    bankRef: '',
                    status: 'success',
                    paidAt: admin.firestore.FieldValue.serverTimestamp(),
                    confirmedBy: '',
                    receiptUrl: '',
                    note: `MoMo IPN: ${orderInfo}`,
                    createdAt: admin.firestore.FieldValue.serverTimestamp(),
                });

                await sendNotification({
                    userId: invoice.tenantId,
                    senderId: 'system',
                    title: '✅ Thanh toán thành công',
                    body: `Đã nhận ${Number(amount).toLocaleString('vi-VN')}₫ cho hóa đơn tháng ${invoice.month}.`,
                    type: 'payment',
                    refId: invoiceId,
                    refType: 'invoice',
                });
            }
        } else {
            if (txnData.tenantId) {
                await sendNotification({
                    userId: txnData.tenantId,
                    senderId: 'system',
                    title: '❌ Thanh toán thất bại',
                    body: `Giao dịch MoMo thất bại: ${message}. Vui lòng thử lại.`,
                    type: 'payment',
                    refId: txnData.invoiceId,
                    refType: 'invoice',
                });
            }
        }

        res.status(200).json({ message: 'OK' });

    } catch (error) {
        functions.logger.error('MoMo IPN error:', error);
        res.status(200).json({ message: 'OK' });
    }
});

// ─────────────────────────────────────────────────────────
// FUNCTION 2: Kiểm tra hóa đơn quá hạn — 8:00 sáng mỗi ngày
// ─────────────────────────────────────────────────────────
export const checkOverdueInvoices = functions.pubsub
    .schedule('0 8 * * *')
    .timeZone('Asia/Ho_Chi_Minh')
    .onRun(async () => {
        const now = admin.firestore.Timestamp.now();
        const batch = db.batch();
        let count = 0;

        const snap = await db
            .collection('invoices')
            .where('status', 'in', ['unpaid', 'partial'])
            .where('dueDate', '<', now)
            .get();

        for (const doc of snap.docs) {
            const invoice = doc.data();
            batch.update(doc.ref, {
                status: 'overdue',
                updatedAt: admin.firestore.FieldValue.serverTimestamp(),
            });

            const notiRef = db.collection('notifications').doc();
            batch.set(notiRef, {
                userId: invoice.tenantId,
                senderId: 'system',
                title: '⚠️ Hóa đơn quá hạn',
                body: `Hóa đơn tháng ${invoice.month} đã quá hạn. Còn ${Number(invoice.remainingAmount).toLocaleString('vi-VN')}₫.`,
                type: 'invoice',
                refId: doc.id,
                refType: 'invoice',
                isRead: false,
                readAt: null,
                deepLink: '',
                imageUrl: '',
                priority: 'high',
                createdAt: admin.firestore.FieldValue.serverTimestamp(),
            });
            count++;
        }

        await batch.commit();
        functions.logger.info(`Đã cập nhật ${count} hóa đơn quá hạn.`);
        return null;
    });

// ─────────────────────────────────────────────────────────
// FUNCTION 3: Nhắc đóng tiền — 9:00 sáng mỗi ngày
// ─────────────────────────────────────────────────────────
export const sendPaymentReminders = functions.pubsub
    .schedule('0 9 * * *')
    .timeZone('Asia/Ho_Chi_Minh')
    .onRun(async () => {
        const now = new Date();
        const in3Day = new Date(now);
        in3Day.setDate(now.getDate() + 3);

        const snap = await db
            .collection('invoices')
            .where('status', 'in', ['unpaid', 'partial'])
            .where('dueDate', '>=', admin.firestore.Timestamp.fromDate(now))
            .where('dueDate', '<=', admin.firestore.Timestamp.fromDate(in3Day))
            .get();

        const batch = db.batch();
        let count = 0;

        for (const doc of snap.docs) {
            const invoice = doc.data();
            const notiRef = db.collection('notifications').doc();
            batch.set(notiRef, {
                userId: invoice.tenantId,
                senderId: 'system',
                title: '💰 Nhắc đóng tiền phòng',
                body: `Hóa đơn tháng ${invoice.month} sẽ đến hạn trong 3 ngày. Vui lòng thanh toán ${Number(invoice.remainingAmount).toLocaleString('vi-VN')}₫.`,
                type: 'invoice',
                refId: doc.id,
                refType: 'invoice',
                isRead: false,
                readAt: null,
                deepLink: '',
                imageUrl: '',
                priority: 'high',
                createdAt: admin.firestore.FieldValue.serverTimestamp(),
            });
            count++;
        }

        await batch.commit();
        functions.logger.info(`Đã gửi ${count} nhắc nhở đóng tiền.`);
        return null;
    });

// ─────────────────────────────────────────────────────────
// FUNCTION 4: Nhắc hợp đồng sắp hết hạn — 9:30 sáng
// ─────────────────────────────────────────────────────────
export const checkExpiringContracts = functions.pubsub
    .schedule('30 9 * * *')
    .timeZone('Asia/Ho_Chi_Minh')
    .onRun(async () => {
        const now = new Date();
        const in30Day = new Date(now);
        in30Day.setDate(now.getDate() + 30);

        const snap = await db
            .collection('contracts')
            .where('status', '==', 'active')
            .where('endDate', '>=', admin.firestore.Timestamp.fromDate(now))
            .where('endDate', '<=', admin.firestore.Timestamp.fromDate(in30Day))
            .get();

        const batch = db.batch();
        let count = 0;

        for (const doc of snap.docs) {
            const contract = doc.data();
            const endDate = contract.endDate.toDate() as Date;
            const daysLeft = Math.ceil(
                (endDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)
            );

            const notiTenant = db.collection('notifications').doc();
            batch.set(notiTenant, {
                userId: contract.tenantId,
                senderId: 'system',
                title: '📋 Hợp đồng sắp hết hạn',
                body: `Hợp đồng ${contract.contractCode} còn ${daysLeft} ngày. Liên hệ chủ nhà để gia hạn.`,
                type: 'contract',
                refId: doc.id,
                refType: 'contract',
                isRead: false,
                readAt: null,
                deepLink: '',
                imageUrl: '',
                priority: 'high',
                createdAt: admin.firestore.FieldValue.serverTimestamp(),
            });

            const notiOwner = db.collection('notifications').doc();
            batch.set(notiOwner, {
                userId: contract.ownerId,
                senderId: 'system',
                title: '📋 HĐ phòng sắp hết hạn',
                body: `Hợp đồng ${contract.contractCode} còn ${daysLeft} ngày.`,
                type: 'contract',
                refId: doc.id,
                refType: 'contract',
                isRead: false,
                readAt: null,
                deepLink: '',
                imageUrl: '',
                priority: 'normal',
                createdAt: admin.firestore.FieldValue.serverTimestamp(),
            });
            count++;
        }

        await batch.commit();
        functions.logger.info(`Đã gửi nhắc ${count} hợp đồng sắp hết hạn.`);
        return null;
    });

// ─────────────────────────────────────────────────────────
// FUNCTION 5: Tự động expire contract — 00:05 mỗi ngày
// ─────────────────────────────────────────────────────────
export const autoExpireContracts = functions.pubsub
    .schedule('5 0 * * *')
    .timeZone('Asia/Ho_Chi_Minh')
    .onRun(async () => {
        const now = admin.firestore.Timestamp.now();
        const batch = db.batch();

        const snap = await db
            .collection('contracts')
            .where('status', '==', 'active')
            .where('endDate', '<', now)
            .get();

        for (const doc of snap.docs) {
            const contract = doc.data();
            batch.update(doc.ref, {
                status: 'expired',
                updatedAt: admin.firestore.FieldValue.serverTimestamp(),
            });

            if (contract.roomId) {
                const roomRef = db.collection('rooms').doc(contract.roomId);
                batch.update(roomRef, {
                    status: 'available',
                    currentTenants: 0,
                    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
                });
            }
        }

        await batch.commit();
        functions.logger.info(`Đã expire ${snap.size} hợp đồng.`);
        return null;
    });

// ─────────────────────────────────────────────────────────
// FUNCTION 6: Tạo báo cáo tháng — 1:00 sáng ngày 1 hàng tháng
// ─────────────────────────────────────────────────────────
export const generateMonthlyReport = functions.pubsub
    .schedule('0 1 1 * *')
    .timeZone('Asia/Ho_Chi_Minh')
    .onRun(async () => {
        const now = new Date();
        const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        const month = `${lastMonth.getFullYear()}-${String(lastMonth.getMonth() + 1).padStart(2, '0')}`;

        const buildingsSnap = await db
            .collection('buildings')
            .where('status', '==', 'active')
            .get();

        for (const buildingDoc of buildingsSnap.docs) {
            const buildingId = buildingDoc.id;

            const invSnap = await db
                .collection('invoices')
                .where('buildingId', '==', buildingId)
                .where('month', '==', month)
                .get();

            const invoices = invSnap.docs.map((d) => d.data());
            const paid = invoices.filter((i) => i.status === 'paid');
            const totalRevenue = paid.reduce((s, i) => s + (i.totalAmount ?? 0), 0);

            const roomsSnap = await db
                .collection('rooms')
                .where('buildingId', '==', buildingId)
                .get();
            const rooms = roomsSnap.docs.map((d) => d.data());
            const occupied = rooms.filter((r) => r.status === 'rented').length;

            await db.collection('reports').add({
                buildingId,
                type: 'monthly',
                period: month,
                totalRevenue,
                totalExpense: 0,
                netIncome: totalRevenue,
                totalRooms: rooms.length,
                occupiedRooms: occupied,
                vacantRooms: rooms.length - occupied,
                occupancyRate: rooms.length > 0
                    ? Math.round((occupied / rooms.length) * 100) : 0,
                totalTenants: occupied,
                newContracts: 0,
                terminatedContracts: 0,
                totalInvoices: invoices.length,
                paidInvoices: paid.length,
                overdueInvoices: invoices.filter((i) => i.status === 'overdue').length,
                collectionRate: invoices.length > 0
                    ? Math.round((paid.length / invoices.length) * 100) : 0,
                totalIncidents: 0,
                resolvedIncidents: 0,
                avgResolutionTime: 0,
                chartData: {},
                generatedBy: 'system',
                generatedAt: admin.firestore.FieldValue.serverTimestamp(),
            });
        }

        functions.logger.info(`Đã tạo báo cáo tháng ${month}.`);
        return null;
    });

// ─────────────────────────────────────────────────────────
// FUNCTION 7: Gửi FCM Push khi có notification mới
// ─────────────────────────────────────────────────────────
export const sendPushOnNewNotification = functions.firestore
    .document('notifications/{notiId}')
    .onCreate(async (snap) => {
        const noti = snap.data();
        if (!noti?.userId) return;

        try {
            const userSnap = await db.collection('users').doc(noti.userId).get();
            if (!userSnap.exists) return;

            const fcmToken = userSnap.data()?.fcmToken;
            if (!fcmToken) return;

            await admin.messaging().send({
                token: fcmToken,
                notification: {
                    title: noti.title,
                    body: noti.body,
                },
                data: {
                    type: noti.type ?? '',
                    refId: noti.refId ?? '',
                    refType: noti.refType ?? '',
                    notiId: snap.id,
                },
                android: {
                    notification: {
                        channelId: 'default',
                        priority: noti.priority === 'high' ? 'high' : 'default',
                    },
                },
                apns: {
                    payload: { aps: { badge: 1, sound: 'default' } },
                },
            });
        } catch (error) {
            functions.logger.error('Lỗi gửi push notification:', error);
        }
    });

// ─────────────────────────────────────────────────────────
// HELPER: Tạo notification trong Firestore
// ─────────────────────────────────────────────────────────
async function sendNotification(params: {
    userId: string;
    senderId: string;
    title: string;
    body: string;
    type: string;
    refId: string;
    refType: string;
    priority?: string;
}): Promise<void> {
    await db.collection('notifications').add({
        ...params,
        priority: params.priority ?? 'normal',
        isRead: false,
        readAt: null,
        deepLink: '',
        imageUrl: '',
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
    });
}