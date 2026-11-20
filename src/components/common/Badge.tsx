// src/components/common/Badge.tsx

import React from 'react';
import { View, Text, StyleSheet, ViewStyle } from 'react-native';
import { APP_COLORS, FONTS } from '../../config/constants';

export type BadgeVariant =
    | 'primary' | 'success' | 'danger' | 'warning'
    | 'info' | 'gray' | 'custom';

export type BadgeSize = 'sm' | 'md' | 'lg';

interface BadgeProps {
    label: string;
    variant?: BadgeVariant;
    size?: BadgeSize;
    dot?: boolean;     // Hiện chấm tròn trước label
    bg?: string;      // Màu nền tuỳ chỉnh (khi variant='custom')
    color?: string;      // Màu chữ tuỳ chỉnh
    style?: ViewStyle;
}

const VARIANT_MAP: Record<BadgeVariant, { bg: string; color: string }> = {
    primary: { bg: '#EFF6FF', color: APP_COLORS.primary },
    success: { bg: '#F0FDF4', color: '#16A34A' },
    danger: { bg: '#FEF2F2', color: '#DC2626' },
    warning: { bg: '#FFFBEB', color: '#D97706' },
    info: { bg: '#F0F9FF', color: '#0284C7' },
    gray: { bg: '#F3F4F6', color: '#6B7280' },
    custom: { bg: '#F3F4F6', color: '#6B7280' },
};

const SIZE_MAP: Record<BadgeSize, { px: number; py: number; fs: number; r: number }> = {
    sm: { px: 6, py: 2, fs: 10, r: 4 },
    md: { px: 10, py: 4, fs: 12, r: 6 },
    lg: { px: 14, py: 6, fs: 13, r: 8 },
};

export default function Badge({
    label,
    variant = 'gray',
    size = 'md',
    dot = false,
    bg,
    color,
    style,
}: BadgeProps) {
    const v = VARIANT_MAP[variant];
    const s = SIZE_MAP[size];

    const bgColor = bg ?? v.bg;
    const textColor = color ?? v.color;

    return (
        <View style={[{
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: bgColor,
            borderRadius: s.r,
            paddingHorizontal: s.px,
            paddingVertical: s.py,
            alignSelf: 'flex-start',
        }, style]}>
            {dot && (
                <View style={[styles.dot, { backgroundColor: textColor }]} />
            )}
            <Text style={{
                fontSize: s.fs,
                fontFamily: FONTS.semiBold,
                color: textColor,
            }}>
                {label}
            </Text>
        </View>
    );
}

// ── Preset badges hay dùng ────────────────────────────────
export function StatusBadge({ status }: { status: string }) {
    const MAP: Record<string, { label: string; variant: BadgeVariant }> = {
        active: { label: 'Đang thuê', variant: 'primary' },
        available: { label: 'Còn trống', variant: 'success' },
        rented: { label: 'Đang thuê', variant: 'primary' },
        maintenance: { label: 'Bảo trì', variant: 'warning' },
        reserved: { label: 'Đã đặt', variant: 'info' },
        paid: { label: 'Đã thu', variant: 'success' },
        unpaid: { label: 'Chưa thu', variant: 'primary' },
        overdue: { label: 'Quá hạn', variant: 'danger' },
        partial: { label: 'Một phần', variant: 'warning' },
        pending: { label: 'Chờ xử lý', variant: 'danger' },
        resolved: { label: 'Đã xong', variant: 'success' },
        in_progress: { label: 'Đang sửa', variant: 'primary' },
        cancelled: { label: 'Đã hủy', variant: 'gray' },
        terminated: { label: 'Chấm dứt', variant: 'danger' },
        expired: { label: 'Hết hạn', variant: 'gray' },
        moved_out: { label: 'Đã rời', variant: 'gray' },
    };

    const cfg = MAP[status] ?? { label: status, variant: 'gray' as BadgeVariant };
    return <Badge label={cfg.label} variant={cfg.variant} dot />;
}

const styles = StyleSheet.create({
    dot: {
        width: 6, height: 6,
        borderRadius: 3,
        marginRight: 5,
    },
});
