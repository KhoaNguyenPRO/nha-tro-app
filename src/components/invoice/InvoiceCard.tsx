// src/components/invoice/InvoiceCard.tsx

import React from 'react';
import {
    View, Text, TouchableOpacity, StyleSheet,
} from 'react-native';
import { format } from 'date-fns';
import { Invoice } from '../../types';
import { APP_COLORS, FONTS } from '../../config/constants';
import { StatusBadge } from '../common/Badge';

interface Props {
    invoice: Invoice;
    onPress: () => void;
    onLongPress?: () => void;
    showRoom?: boolean;   // Hiện thêm mã phòng (dùng ở màn hình admin)
}

export default function InvoiceCard({
    invoice, onPress, onLongPress, showRoom = false,
}: Props) {
    const fmtDue = () => {
        try {
            return format((invoice.dueDate as any)?.toDate?.() ?? new Date(), 'dd/MM/yyyy');
        } catch { return '---'; }
    };

    const isOverdue = invoice.status === 'overdue';
    const isPaid = invoice.status === 'paid';
    const needsPay = invoice.status === 'unpaid' || isOverdue;

    return (
        <TouchableOpacity
            style={[styles.card, isOverdue && styles.cardOverdue]}
            onPress={onPress}
            onLongPress={onLongPress}
            activeOpacity={0.85}
        >
            {/* Dòng 1: mã HĐ + badge */}
            <View style={styles.row}>
                <View>
                    <Text style={styles.code}>{invoice.invoiceCode}</Text>
                    {showRoom && (
                        <Text style={styles.room}>Phòng {invoice.roomId?.slice(0, 8)}</Text>
                    )}
                </View>
                <StatusBadge status={invoice.status} />
            </View>

            {/* Tháng */}
            <Text style={styles.month}>Tháng {invoice.month}</Text>

            {/* Chi tiết tiền */}
            <View style={styles.amtGrid}>
                <AmtRow label="Tiền thuê" value={invoice.rentAmount} />
                <AmtRow label="Điện" value={invoice.electricAmount} />
                <AmtRow label="Nước" value={invoice.waterAmount} />
                {invoice.serviceAmount > 0 && (
                    <AmtRow label="Dịch vụ" value={invoice.serviceAmount} />
                )}
                {invoice.discountAmount > 0 && (
                    <AmtRow label="Giảm giá" value={-invoice.discountAmount} isDiscount />
                )}
                {invoice.penaltyAmount > 0 && (
                    <AmtRow label="Phụ phí trễ" value={invoice.penaltyAmount} isPenalty />
                )}
            </View>

            {/* Tổng cộng */}
            <View style={styles.totalRow}>
                <View>
                    <Text style={styles.totalLabel}>Tổng cộng</Text>
                    {invoice.paidAmount > 0 && !isPaid && (
                        <Text style={styles.paidAmt}>
                            Đã trả: {invoice.paidAmount.toLocaleString('vi-VN')}₫
                        </Text>
                    )}
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                    <Text style={styles.totalAmt}>
                        {invoice.totalAmount.toLocaleString('vi-VN')}₫
                    </Text>
                    {needsPay && (
                        <Text style={styles.remainAmt}>
                            Còn: {invoice.remainingAmount.toLocaleString('vi-VN')}₫
                        </Text>
                    )}
                </View>
            </View>

            {/* Footer: hạn thanh toán */}
            <View style={styles.footer}>
                <Text style={[styles.dueDate, isOverdue && styles.dueDateOverdue]}>
                    {isOverdue ? '⚠️' : '📅'} Hạn: {fmtDue()}
                </Text>
                {isPaid && (
                    <Text style={styles.paidLabel}>✓ Đã thanh toán đủ</Text>
                )}
            </View>
        </TouchableOpacity>
    );
}

// ── Component phụ: 1 dòng tiền ────────────────────────────
function AmtRow({
    label, value, isDiscount, isPenalty,
}: {
    label: string; value: number;
    isDiscount?: boolean; isPenalty?: boolean;
}) {
    if (!value) return null;
    const color = isDiscount ? APP_COLORS.success
        : isPenalty ? APP_COLORS.danger
            : APP_COLORS.textMuted;

    return (
        <View style={amtStyles.row}>
            <Text style={amtStyles.label}>{label}</Text>
            <Text style={[amtStyles.value, { color }]}>
                {isDiscount ? '-' : ''}{Math.abs(value).toLocaleString('vi-VN')}₫
            </Text>
        </View>
    );
}

const amtStyles = StyleSheet.create({
    row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3 },
    label: { fontSize: 12, color: APP_COLORS.textMuted },
    value: { fontSize: 12, fontFamily: FONTS.medium },
});

// ── Styles ────────────────────────────────────────────────
const styles = StyleSheet.create({
    card: {
        backgroundColor: '#FFFFFF', borderRadius: 14, padding: 14,
        marginBottom: 10, elevation: 2,
        shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.06, shadowRadius: 4,
    },
    cardOverdue: { borderWidth: 1.5, borderColor: '#FECACA', backgroundColor: '#FFFAFA' },
    row: {
        flexDirection: 'row', justifyContent: 'space-between',
        alignItems: 'flex-start', marginBottom: 4,
    },
    code: { fontSize: 15, fontFamily: FONTS.bold, color: APP_COLORS.text },
    room: { fontSize: 11, color: APP_COLORS.textMuted, marginTop: 2 },
    month: { fontSize: 12, color: APP_COLORS.textMuted, marginBottom: 10 },
    amtGrid: { backgroundColor: '#F9FAFB', borderRadius: 8, padding: 10, marginBottom: 12 },
    totalRow: {
        flexDirection: 'row', justifyContent: 'space-between',
        alignItems: 'flex-start', paddingTop: 10,
        borderTopWidth: 1, borderTopColor: '#E5E7EB', marginBottom: 8,
    },
    totalLabel: { fontSize: 12, color: APP_COLORS.textMuted },
    paidAmt: { fontSize: 11, color: APP_COLORS.success, marginTop: 2 },
    totalAmt: { fontSize: 18, fontFamily: FONTS.bold, color: APP_COLORS.primary },
    remainAmt: { fontSize: 12, fontFamily: FONTS.semiBold, color: APP_COLORS.danger, marginTop: 2 },
    footer: {
        flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    },
    dueDate: { fontSize: 12, color: APP_COLORS.textMuted },
    dueDateOverdue: { color: APP_COLORS.danger, fontFamily: FONTS.semiBold },
    paidLabel: { fontSize: 12, color: APP_COLORS.success, fontFamily: FONTS.semiBold },
});
