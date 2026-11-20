// src/screens/tenant/PaymentScreen.tsx
// Thêm: lưu Payment + MomoTransaction vào Firestore

import React, { useState } from 'react';
import {
    View, Text, TouchableOpacity, StyleSheet,
    ScrollView, Alert, ActivityIndicator, Image, Linking,
} from 'react-native';
import {
    updateDoc, doc, serverTimestamp, addDoc, collection,
} from 'firebase/firestore';

import { db } from '../../config/firebase';
import { COLLECTIONS, APP_COLORS, FONTS } from '../../config/constants';
import { Invoice } from '../../types';
import { useAppSelector } from '../../store';

const MOMO_PHONE = '0964768434';

export default function PaymentScreen({ navigation, route }: any) {
    const { invoice }: { invoice: Invoice } = route.params;
    const { user } = useAppSelector((s) => s.auth);

    const [showQR, setShowQR] = useState(false);
    const [isMarking, setIsMarking] = useState(false);

    const remaining = invoice.remainingAmount ?? 0;
    const amtFmt = (n: number) => n.toLocaleString('vi-VN') + '₫';

    const orderInfo = encodeURIComponent(`${invoice.invoiceCode} T${invoice.month}`);
    const qrUrl = `https://img.vietqr.io/image/MOMO-${MOMO_PHONE}-compact2.png`
        + `?amount=${remaining}&addInfo=${orderInfo}&accountName=Chu%20Nha%20Tro`;

    const openMoMo = () => {
        const deeplink = `momo://transfer?phone=${MOMO_PHONE}&amount=${remaining}&comment=${orderInfo}`;
        Linking.openURL(deeplink).catch(() =>
            Linking.openURL('https://play.google.com/store/apps/details?id=com.mservice.momotransfer')
        );
    };

    // ── Xác nhận đã chuyển khoản → lưu Payment + MomoTransaction ──
    const handleMarkPaid = () => {
        Alert.alert(
            'Xác nhận thanh toán',
            'Bạn xác nhận đã chuyển khoản thành công?\n\nChủ nhà sẽ kiểm tra và xác nhận lại.',
            [
                { text: 'Hủy', style: 'cancel' },
                {
                    text: 'Đã thanh toán',
                    onPress: async () => {
                        setIsMarking(true);
                        try {
                            const now = serverTimestamp();
                            const orderId = `${invoice.invoiceCode}_${Date.now()}`;
                            const requestId = `REQ_${Date.now()}`;

                            // 1. Lưu Payment
                            const paymentRef = await addDoc(collection(db, COLLECTIONS.PAYMENTS), {
                                invoiceId: invoice.invoiceId,
                                tenantId: user!.uid,
                                roomId: invoice.roomId,
                                buildingId: invoice.buildingId ?? 'building_default',
                                amount: remaining,
                                method: 'momo',
                                momoOrderId: orderId,
                                momoTransactionId: '',
                                momoMessage: `${invoice.invoiceCode} tháng ${invoice.month}`,
                                momoSignature: '',
                                bankRef: '',
                                status: 'pending',
                                paidAt: now,
                                confirmedBy: '',
                                receiptUrl: '',
                                note: 'Người thuê tự báo đã chuyển khoản MoMo',
                                createdAt: now,
                            });

                            // 2. Lưu MomoTransaction
                            await addDoc(collection(db, COLLECTIONS.MOMO_TRANSACTIONS), {
                                paymentId: paymentRef.id,
                                invoiceId: invoice.invoiceId,
                                tenantId: user!.uid,
                                partnerCode: 'MOMOXXXX',
                                orderId,
                                requestId,
                                amount: remaining,
                                orderInfo: `${invoice.invoiceCode} T${invoice.month}`,
                                redirectUrl: '',
                                ipnUrl: '',
                                requestType: 'payWithMethod',
                                payUrl: '',
                                deeplink: `momo://transfer?phone=${MOMO_PHONE}&amount=${remaining}`,
                                qrCodeUrl: qrUrl,
                                signature: '',
                                resultCode: -1,  // chưa xác nhận
                                message: 'Chờ xác nhận',
                                transId: '',
                                status: 'pending',
                                expireTime: null,
                                rawRequest: JSON.stringify({ phone: MOMO_PHONE, amount: remaining, orderId }),
                                rawResponse: '',
                                createdAt: now,
                                updatedAt: now,
                            });

                            // 3. Cập nhật trạng thái invoice
                            await updateDoc(doc(db, COLLECTIONS.INVOICES, invoice.invoiceId), {
                                status: 'partial',
                                paidAmount: remaining,
                                remainingAmount: 0,
                                updatedAt: now,
                            });

                            Alert.alert(
                                '✅ Đã ghi nhận',
                                'Thanh toán đã được ghi nhận. Chờ chủ nhà xác nhận.',
                                [{ text: 'OK', onPress: () => navigation.goBack() }]
                            );
                        } catch (e: any) {
                            Alert.alert('Lỗi', e.message);
                        } finally {
                            setIsMarking(false);
                        }
                    },
                },
            ]
        );
    };

    return (
        <View style={{ flex: 1, backgroundColor: '#F9FAFB' }}>
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()}>
                    <Text style={styles.backBtn}>← Quay lại</Text>
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Thanh toán hóa đơn</Text>
                <View style={{ width: 70 }} />
            </View>

            <ScrollView contentContainerStyle={styles.content}>

                {/* Tóm tắt hóa đơn */}
                <View style={styles.summaryCard}>
                    <Text style={styles.monthLabel}>Hóa đơn tháng {invoice.month}</Text>
                    <Text style={styles.invoiceCode}>{invoice.invoiceCode}</Text>
                    {[
                        { label: 'Tiền thuê', amount: invoice.rentAmount ?? 0 },
                        { label: 'Tiền điện', amount: invoice.electricAmount ?? 0 },
                        { label: 'Tiền nước', amount: invoice.waterAmount ?? 0 },
                        { label: 'Dịch vụ khác', amount: invoice.serviceAmount ?? 0 },
                    ].map((row) => row.amount > 0 && (
                        <View key={row.label} style={styles.row}>
                            <Text style={styles.rowLabel}>{row.label}</Text>
                            <Text style={styles.rowAmt}>{amtFmt(row.amount)}</Text>
                        </View>
                    ))}
                    <View style={styles.divider} />
                    {(invoice.paidAmount ?? 0) > 0 && (
                        <View style={styles.row}>
                            <Text style={styles.rowLabel}>Đã thanh toán</Text>
                            <Text style={[styles.rowAmt, { color: '#16A34A' }]}>-{amtFmt(invoice.paidAmount)}</Text>
                        </View>
                    )}
                    <View style={styles.row}>
                        <Text style={styles.grandLabel}>Còn phải trả</Text>
                        <Text style={styles.grandAmt}>{amtFmt(remaining)}</Text>
                    </View>
                </View>

                {invoice.status === 'paid' ? (
                    <View style={styles.paidBadge}>
                        <Text style={styles.paidText}>✅ Hóa đơn đã được thanh toán</Text>
                    </View>
                ) : (
                    <>
                        <TouchableOpacity style={styles.qrBtn} onPress={() => setShowQR(!showQR)}>
                            <Text style={styles.qrBtnIcon}>📱</Text>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.qrBtnTitle}>{showQR ? 'Ẩn mã QR' : 'Hiện mã QR MoMo'}</Text>
                                <Text style={styles.qrBtnSub}>Quét QR để chuyển khoản {amtFmt(remaining)}</Text>
                            </View>
                            <Text style={{ fontSize: 18 }}>{showQR ? '▲' : '▼'}</Text>
                        </TouchableOpacity>

                        {showQR && (
                            <View style={styles.qrCard}>
                                <Text style={styles.qrTitle}>📲 Quét mã QR để thanh toán</Text>
                                <Image source={{ uri: qrUrl }} style={styles.qrImage} resizeMode="contain" />
                                <View style={styles.qrInfo}>
                                    <Text style={styles.qrInfoLine}>💰 Số tiền: <Text style={styles.qrInfoBold}>{amtFmt(remaining)}</Text></Text>
                                    <Text style={styles.qrInfoLine}>📋 Nội dung: <Text style={styles.qrInfoBold}>{invoice.invoiceCode}</Text></Text>
                                    <Text style={styles.qrInfoLine}>📱 MoMo: <Text style={styles.qrInfoBold}>{MOMO_PHONE}</Text></Text>
                                </View>
                                <Text style={styles.qrHint}>Mở app MoMo → Quét mã → Kiểm tra số tiền → Xác nhận</Text>
                            </View>
                        )}

                        <TouchableOpacity style={styles.momoBtn} onPress={openMoMo}>
                            <Text style={styles.momoBtnIcon}>💜</Text>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.momoBtnTitle}>Mở app MoMo</Text>
                                <Text style={styles.momoBtnSub}>Chuyển thẳng {amtFmt(remaining)} đến {MOMO_PHONE}</Text>
                            </View>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={[styles.confirmBtn, isMarking && { opacity: 0.6 }]}
                            onPress={handleMarkPaid}
                            disabled={isMarking}
                        >
                            {isMarking
                                ? <ActivityIndicator color={APP_COLORS.primary} />
                                : <Text style={styles.confirmBtnText}>✅ Tôi đã chuyển khoản xong</Text>
                            }
                        </TouchableOpacity>

                        <Text style={styles.secureNote}>
                            🔒 Thanh toán qua MoMo · Chủ nhà xác nhận trong vòng 24 giờ
                        </Text>
                    </>
                )}
            </ScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    header: {
        flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
        backgroundColor: '#FFFFFF', paddingHorizontal: 16,
        paddingTop: 56, paddingBottom: 14,
        borderBottomWidth: 1, borderBottomColor: '#E5E7EB',
    },
    backBtn: { fontSize: 15, color: APP_COLORS.primary },
    headerTitle: { fontSize: 17, fontFamily: FONTS.bold, color: APP_COLORS.text },
    content: { padding: 16, paddingBottom: 40 },
    summaryCard: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 20, marginBottom: 14, elevation: 3 },
    monthLabel: { fontSize: 13, color: APP_COLORS.textMuted, marginBottom: 2 },
    invoiceCode: { fontSize: 18, fontFamily: FONTS.bold, color: APP_COLORS.text, marginBottom: 16 },
    row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 7, borderBottomWidth: 0.5, borderColor: '#F3F4F6' },
    rowLabel: { fontSize: 14, color: APP_COLORS.textMuted },
    rowAmt: { fontSize: 14, fontFamily: FONTS.semiBold, color: APP_COLORS.text },
    divider: { borderTopWidth: 1.5, borderColor: APP_COLORS.primary, marginVertical: 10 },
    grandLabel: { fontSize: 16, fontFamily: FONTS.bold, color: APP_COLORS.text },
    grandAmt: { fontSize: 22, fontFamily: FONTS.bold, color: APP_COLORS.primary },
    qrBtn: {
        backgroundColor: '#FFFFFF', borderRadius: 14, padding: 16,
        flexDirection: 'row', alignItems: 'center', gap: 12,
        marginBottom: 10, elevation: 2,
        borderWidth: 1.5, borderColor: APP_COLORS.primary,
    },
    qrBtnIcon: { fontSize: 26 },
    qrBtnTitle: { fontSize: 15, fontFamily: FONTS.bold, color: APP_COLORS.primary },
    qrBtnSub: { fontSize: 12, color: APP_COLORS.textMuted, marginTop: 2 },
    qrCard: { backgroundColor: '#FFFFFF', borderRadius: 14, padding: 20, alignItems: 'center', marginBottom: 14, elevation: 2 },
    qrTitle: { fontSize: 15, fontFamily: FONTS.bold, color: APP_COLORS.text, marginBottom: 12 },
    qrImage: { width: 220, height: 220, marginBottom: 12 },
    qrInfo: { backgroundColor: '#F9FAFB', borderRadius: 10, padding: 12, width: '100%', gap: 4, marginBottom: 10 },
    qrInfoLine: { fontSize: 13, color: APP_COLORS.textMuted },
    qrInfoBold: { fontFamily: FONTS.bold, color: APP_COLORS.text },
    qrHint: { fontSize: 12, color: APP_COLORS.textMuted, textAlign: 'center' },
    momoBtn: {
        backgroundColor: '#AE2070', borderRadius: 14, padding: 18,
        flexDirection: 'row', alignItems: 'center', gap: 14,
        marginBottom: 10, elevation: 2,
    },
    momoBtnIcon: { fontSize: 28 },
    momoBtnTitle: { fontSize: 16, fontFamily: FONTS.bold, color: '#FFFFFF' },
    momoBtnSub: { fontSize: 12, color: 'rgba(255,255,255,0.85)', marginTop: 2 },
    confirmBtn: {
        backgroundColor: '#F0FDF4', borderRadius: 14, padding: 16,
        alignItems: 'center', marginBottom: 10,
        borderWidth: 1.5, borderColor: '#16A34A',
    },
    confirmBtnText: { fontSize: 15, fontFamily: FONTS.bold, color: '#16A34A' },
    paidBadge: { backgroundColor: '#F0FDF4', borderRadius: 12, padding: 16, alignItems: 'center', borderWidth: 1, borderColor: '#BBF7D0' },
    paidText: { fontSize: 15, fontFamily: FONTS.bold, color: '#16A34A' },
    secureNote: { fontSize: 12, color: APP_COLORS.textMuted, textAlign: 'center', marginTop: 4 },
});
