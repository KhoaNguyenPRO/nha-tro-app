// src/screens/admin/invoices/InvoiceDetailScreen.tsx
// Thêm: lưu Payment khi xác nhận thu tiền mặt

import React, { useState } from 'react';
import {
    View, Text, ScrollView, TouchableOpacity,
    StyleSheet, Alert, ActivityIndicator,
} from 'react-native';
import {
    updateDoc, doc, serverTimestamp, addDoc, collection,
} from 'firebase/firestore';
import { format } from 'date-fns';
import { vi } from 'date-fns/locale';

import { db } from '../../../config/firebase';
import { COLLECTIONS, APP_COLORS, FONTS } from '../../../config/constants';
import { Invoice } from '../../../types';
import { useAppSelector } from '../../../store';

const STATUS_CFG: Record<string, { label: string; color: string; bg: string }> = {
    paid: { label: 'Đã thu', color: '#16A34A', bg: '#F0FDF4' },
    unpaid: { label: 'Chưa thu', color: '#2563EB', bg: '#EFF6FF' },
    overdue: { label: 'Quá hạn', color: '#DC2626', bg: '#FEF2F2' },
    partial: { label: 'Một phần', color: '#D97706', bg: '#FFFBEB' },
    cancelled: { label: 'Đã hủy', color: '#6B7280', bg: '#F3F4F6' },
};

export default function InvoiceDetailScreen({ navigation, route }: any) {
    const { invoice: initInvoice }: { invoice: Invoice } = route.params;
    const { user } = useAppSelector((s) => s.auth);

    const [invoice, setInvoice] = useState<Invoice>(initInvoice);
    const [isSaving, setIsSaving] = useState(false);

    const cfg = STATUS_CFG[invoice.status] ?? STATUS_CFG.unpaid;
    const isPaid = invoice.status === 'paid';
    const isCancelled = invoice.status === 'cancelled';
    const canAct = !isPaid && !isCancelled;
    const amtFmt = (n: number) => (n ?? 0).toLocaleString('vi-VN') + '₫';

    const fmtTs = (ts: any) => {
        try { return format(ts?.toDate?.() ?? new Date(ts), 'HH:mm dd/MM/yyyy', { locale: vi }); }
        catch { return '---'; }
    };

    // ── Xác nhận thu tiền mặt → lưu Payment ──────────────
    const handleConfirmPaid = () => {
        Alert.alert('💳 Xác nhận thu tiền mặt', `Thu: ${amtFmt(invoice.remainingAmount)}`, [
            { text: 'Hủy', style: 'cancel' },
            {
                text: 'Xác nhận',
                onPress: async () => {
                    setIsSaving(true);
                    try {
                        const now = serverTimestamp();

                        // 1. Lưu Payment
                        await addDoc(collection(db, COLLECTIONS.PAYMENTS), {
                            invoiceId: invoice.invoiceId,
                            tenantId: invoice.tenantId,
                            roomId: invoice.roomId,
                            buildingId: (invoice as any).buildingId ?? 'building_default',
                            amount: invoice.remainingAmount,
                            method: 'cash',
                            momoOrderId: '',
                            momoTransactionId: '',
                            momoMessage: '',
                            momoSignature: '',
                            bankRef: '',
                            status: 'success',
                            paidAt: now,
                            confirmedBy: user!.uid,
                            receiptUrl: '',
                            note: `Thu tiền mặt tháng ${invoice.month}`,
                            createdAt: now,
                        });

                        // 2. Cập nhật hóa đơn
                        await updateDoc(doc(db, COLLECTIONS.INVOICES, invoice.invoiceId), {
                            status: 'paid',
                            paidAmount: invoice.totalAmount,
                            remainingAmount: 0,
                            updatedAt: now,
                        });

                        // 3. Gửi thông báo tenant
                        await addDoc(collection(db, COLLECTIONS.NOTIFICATIONS), {
                            userId: invoice.tenantId,
                            senderId: user!.uid,
                            title: '✅ Hóa đơn đã được xác nhận',
                            body: `Hóa đơn tháng ${invoice.month} đã được xác nhận thanh toán.`,
                            type: 'invoice',
                            refId: invoice.invoiceId,
                            refType: 'invoice',
                            isRead: false,
                            readAt: null,
                            deepLink: '', imageUrl: '', priority: 'normal',
                            createdAt: now,
                        });

                        setInvoice((i) => ({ ...i, status: 'paid', paidAmount: i.totalAmount, remainingAmount: 0 }));
                        Alert.alert('✅ Thành công', 'Đã xác nhận thu tiền mặt và lưu giao dịch.');
                    } catch (e: any) {
                        Alert.alert('Lỗi', e.message);
                    } finally {
                        setIsSaving(false);
                    }
                },
            },
        ]);
    };

    const handleCancel = () => {
        Alert.alert('🗑️ Hủy hóa đơn', 'Không thể hoàn tác. Tiếp tục?', [
            { text: 'Không', style: 'cancel' },
            {
                text: 'Hủy HĐ', style: 'destructive',
                onPress: async () => {
                    setIsSaving(true);
                    try {
                        await updateDoc(doc(db, COLLECTIONS.INVOICES, invoice.invoiceId), {
                            status: 'cancelled', updatedAt: serverTimestamp(),
                        });
                        setInvoice((i) => ({ ...i, status: 'cancelled' }));
                    } catch (e: any) { Alert.alert('Lỗi', e.message); }
                    finally { setIsSaving(false); }
                },
            },
        ]);
    };

    const handleOverdue = () => {
        Alert.alert('⚠️ Đánh dấu quá hạn', 'Đánh dấu hóa đơn này là quá hạn?', [
            { text: 'Hủy', style: 'cancel' },
            {
                text: 'Xác nhận',
                onPress: async () => {
                    setIsSaving(true);
                    try {
                        await updateDoc(doc(db, COLLECTIONS.INVOICES, invoice.invoiceId), {
                            status: 'overdue', updatedAt: serverTimestamp(),
                        });
                        setInvoice((i) => ({ ...i, status: 'overdue' }));
                    } catch (e: any) { Alert.alert('Lỗi', e.message); }
                    finally { setIsSaving(false); }
                },
            },
        ]);
    };

    const InfoRow = ({ label, value, bold, color }: any) => (
        <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>{label}</Text>
            <Text style={[styles.infoValue, bold && { fontFamily: FONTS.bold, fontSize: 15 }, color && { color }]}>
                {value}
            </Text>
        </View>
    );

    return (
        <View style={{ flex: 1, backgroundColor: '#F9FAFB' }}>
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()}>
                    <Text style={styles.backBtn}>← Quay lại</Text>
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Chi tiết hóa đơn</Text>
                <View style={{ width: 70 }} />
            </View>

            <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>

                <View style={styles.heroCard}>
                    <View style={styles.heroTop}>
                        <View>
                            <Text style={styles.heroCode}>{invoice.invoiceCode}</Text>
                            <Text style={styles.heroMonth}>Tháng {invoice.month}</Text>
                        </View>
                        <View style={[styles.statusBadge, { backgroundColor: cfg.bg }]}>
                            <Text style={[styles.statusText, { color: cfg.color }]}>{cfg.label}</Text>
                        </View>
                    </View>
                    <Text style={styles.heroAmt}>{amtFmt(invoice.totalAmount)}</Text>
                    {invoice.remainingAmount > 0 && !isPaid && (
                        <Text style={styles.heroRemain}>Còn lại: {amtFmt(invoice.remainingAmount)}</Text>
                    )}
                </View>

                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>💰 Chi tiết</Text>
                    <InfoRow label="Tiền thuê" value={amtFmt(invoice.rentAmount ?? 0)} />
                    <InfoRow label="Tiền điện" value={amtFmt(invoice.electricAmount ?? 0)} />
                    <InfoRow label="Tiền nước" value={amtFmt(invoice.waterAmount ?? 0)} />
                    {(invoice.serviceAmount ?? 0) > 0 && <InfoRow label="Dịch vụ" value={amtFmt(invoice.serviceAmount ?? 0)} />}
                    {(invoice.penaltyAmount ?? 0) > 0 && <InfoRow label="Phạt" value={amtFmt(invoice.penaltyAmount ?? 0)} color="#DC2626" />}
                    <View style={styles.divider} />
                    <InfoRow label="Tổng cộng" value={amtFmt(invoice.totalAmount ?? 0)} bold />
                    {(invoice.paidAmount ?? 0) > 0 && <InfoRow label="Đã thanh toán" value={amtFmt(invoice.paidAmount ?? 0)} color="#16A34A" />}
                    {invoice.remainingAmount > 0 && <InfoRow label="Còn lại" value={amtFmt(invoice.remainingAmount)} color="#DC2626" bold />}
                </View>

                {(() => {
                    const inv = invoice as any;
                    return (inv.electricEnd || inv.waterEnd) ? (
                        <View style={styles.section}>
                            <Text style={styles.sectionTitle}>📊 Chỉ số</Text>
                            {inv.electricEnd && (<>
                                <InfoRow label="⚡ Điện đầu" value={`${inv.electricStart ?? 0} kWh`} />
                                <InfoRow label="⚡ Điện cuối" value={`${inv.electricEnd} kWh`} />
                                <InfoRow label="⚡ Tiêu thụ" value={`${inv.electricEnd - (inv.electricStart ?? 0)} kWh`} />
                            </>)}
                            {inv.waterEnd && (<>
                                <InfoRow label="💧 Nước đầu" value={`${inv.waterStart ?? 0} m³`} />
                                <InfoRow label="💧 Nước cuối" value={`${inv.waterEnd} m³`} />
                                <InfoRow label="💧 Tiêu thụ" value={`${inv.waterEnd - (inv.waterStart ?? 0)} m³`} />
                            </>)}
                        </View>
                    ) : null;
                })()}

                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>📋 Thông tin</Text>
                    <InfoRow label="Ngày tạo" value={fmtTs(invoice.createdAt)} />
                    <InfoRow label="Cập nhật" value={fmtTs(invoice.updatedAt)} />
                    {invoice.note && <InfoRow label="Ghi chú" value={invoice.note} />}
                </View>

                {canAct && (
                    <View style={styles.actionSection}>
                        <TouchableOpacity
                            style={[styles.actionBtn, { backgroundColor: '#F0FDF4' }, isSaving && { opacity: 0.6 }]}
                            onPress={handleConfirmPaid} disabled={isSaving}
                        >
                            {isSaving
                                ? <ActivityIndicator color="#16A34A" />
                                : <Text style={[styles.actionBtnText, { color: '#16A34A' }]}>💳 Xác nhận thu tiền mặt</Text>
                            }
                        </TouchableOpacity>
                        {invoice.status === 'unpaid' && (
                            <TouchableOpacity style={[styles.actionBtn, { backgroundColor: '#FEF2F2' }]} onPress={handleOverdue} disabled={isSaving}>
                                <Text style={[styles.actionBtnText, { color: '#DC2626' }]}>⚠️ Đánh dấu quá hạn</Text>
                            </TouchableOpacity>
                        )}
                        <TouchableOpacity style={[styles.actionBtn, { backgroundColor: '#F3F4F6' }]} onPress={handleCancel} disabled={isSaving}>
                            <Text style={[styles.actionBtnText, { color: '#6B7280' }]}>🗑️ Hủy hóa đơn</Text>
                        </TouchableOpacity>
                    </View>
                )}

                {isPaid && (
                    <View style={styles.paidBanner}>
                        <Text style={styles.paidBannerText}>✅ Hóa đơn đã được thanh toán đầy đủ</Text>
                    </View>
                )}
                {isCancelled && (
                    <View style={styles.cancelledBanner}>
                        <Text style={styles.cancelledBannerText}>🗑️ Hóa đơn đã bị hủy</Text>
                    </View>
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
    backBtn: { fontSize: 15, color: APP_COLORS.primary, fontFamily: FONTS.medium },
    headerTitle: { fontSize: 17, fontFamily: FONTS.bold, color: APP_COLORS.text },
    content: { padding: 16, paddingBottom: 48 },
    heroCard: {
        backgroundColor: '#FFFFFF', borderRadius: 16, padding: 20,
        marginBottom: 14, elevation: 3,
        borderLeftWidth: 4, borderLeftColor: APP_COLORS.primary,
    },
    heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 },
    heroCode: { fontSize: 18, fontFamily: FONTS.bold, color: APP_COLORS.text },
    heroMonth: { fontSize: 13, color: APP_COLORS.textMuted, marginTop: 2 },
    statusBadge: { borderRadius: 10, paddingHorizontal: 12, paddingVertical: 5 },
    statusText: { fontSize: 13, fontFamily: FONTS.bold },
    heroAmt: { fontSize: 32, fontFamily: FONTS.bold, color: APP_COLORS.primary },
    heroRemain: { fontSize: 14, color: '#DC2626', fontFamily: FONTS.semiBold, marginTop: 4 },
    section: { backgroundColor: '#FFFFFF', borderRadius: 14, padding: 16, marginBottom: 12, elevation: 2 },
    sectionTitle: { fontSize: 14, fontFamily: FONTS.bold, color: APP_COLORS.text, marginBottom: 12, paddingLeft: 10, borderLeftWidth: 3, borderLeftColor: APP_COLORS.primary },
    infoRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8, borderBottomWidth: 0.5, borderBottomColor: '#F3F4F6' },
    infoLabel: { fontSize: 13, color: APP_COLORS.textMuted },
    infoValue: { fontSize: 13, fontFamily: FONTS.medium, color: APP_COLORS.text },
    divider: { borderTopWidth: 1, borderTopColor: '#E5E7EB', marginVertical: 6 },
    actionSection: { gap: 10, marginBottom: 14 },
    actionBtn: { borderRadius: 12, paddingVertical: 14, alignItems: 'center', elevation: 1 },
    actionBtnText: { fontSize: 15, fontFamily: FONTS.bold },
    paidBanner: { backgroundColor: '#F0FDF4', borderRadius: 12, padding: 16, alignItems: 'center', borderWidth: 1, borderColor: '#BBF7D0' },
    paidBannerText: { fontSize: 14, fontFamily: FONTS.bold, color: '#16A34A' },
    cancelledBanner: { backgroundColor: '#F3F4F6', borderRadius: 12, padding: 16, alignItems: 'center' },
    cancelledBannerText: { fontSize: 14, fontFamily: FONTS.bold, color: '#6B7280' },
});
