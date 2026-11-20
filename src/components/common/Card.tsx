// src/components/common/Card.tsx

import React from 'react';
import {
    View, Text, TouchableOpacity,
    StyleSheet, ViewStyle,
} from 'react-native';
import { APP_COLORS, FONTS } from '../../config/constants';

interface CardProps {
    children: React.ReactNode;
    title?: string;
    subtitle?: string;
    rightElement?: React.ReactNode;
    onPress?: () => void;
    style?: ViewStyle;
    padding?: number;
    borderAccent?: string;   // Màu đường viền trái (highlight)
}

export default function Card({
    children,
    title, subtitle, rightElement,
    onPress,
    style,
    padding = 16,
    borderAccent,
}: CardProps) {
    const content = (
        <View style={[
            styles.card,
            { padding },
            borderAccent && { borderLeftWidth: 4, borderLeftColor: borderAccent },
            style,
        ]}>
            {/* Header (nếu có title) */}
            {(title || rightElement) && (
                <View style={styles.header}>
                    <View style={{ flex: 1 }}>
                        {title && <Text style={styles.title}>{title}</Text>}
                        {subtitle && <Text style={styles.subtitle}>{subtitle}</Text>}
                    </View>
                    {rightElement && (
                        <View>{rightElement}</View>
                    )}
                </View>
            )}

            {/* Content */}
            {children}
        </View>
    );

    if (onPress) {
        return (
            <TouchableOpacity activeOpacity={0.88} onPress={onPress}>
                {content}
            </TouchableOpacity>
        );
    }

    return content;
}

// ── Variants thường dùng ──────────────────────────────────
Card.Section = function Section({
    title, children,
}: { title: string; children: React.ReactNode }) {
    return (
        <View style={sectionStyles.container}>
            <Text style={sectionStyles.title}>{title}</Text>
            {children}
        </View>
    );
};

Card.Row = function Row({
    label, value, valueColor,
}: { label: string; value: string; valueColor?: string }) {
    return (
        <View style={rowStyles.row}>
            <Text style={rowStyles.label}>{label}</Text>
            <Text style={[rowStyles.value, valueColor ? { color: valueColor } : {}]}>
                {value || '---'}
            </Text>
        </View>
    );
};

const styles = StyleSheet.create({
    card: {
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        marginBottom: 14,
        elevation: 2,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.06,
        shadowRadius: 4,
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        marginBottom: 12,
    },
    title: { fontSize: 15, fontFamily: FONTS.bold, color: APP_COLORS.text },
    subtitle: { fontSize: 12, color: APP_COLORS.textMuted, marginTop: 2 },
});

const sectionStyles = StyleSheet.create({
    container: { marginBottom: 8 },
    title: {
        fontSize: 13, fontFamily: FONTS.bold, color: APP_COLORS.text,
        marginBottom: 10, paddingLeft: 10,
        borderLeftWidth: 3, borderLeftColor: APP_COLORS.primary,
    },
});

const rowStyles = StyleSheet.create({
    row: {
        flexDirection: 'row', justifyContent: 'space-between',
        alignItems: 'flex-start',
        paddingVertical: 8,
        borderBottomWidth: 0.5, borderBottomColor: '#F3F4F6',
    },
    label: { fontSize: 13, color: APP_COLORS.textMuted, flex: 1 },
    value: { fontSize: 13, fontFamily: FONTS.semiBold, color: APP_COLORS.text, flex: 1.5, textAlign: 'right' },
});
