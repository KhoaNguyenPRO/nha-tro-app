// src/components/common/Button.tsx

import React from 'react';
import {
    TouchableOpacity, Text, StyleSheet,
    ActivityIndicator, View, ViewStyle, TextStyle,
} from 'react-native';
import { APP_COLORS, FONTS } from '../../config/constants';

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'success' | 'ghost' | 'outline';
export type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps {
    label: string;
    onPress: () => void;
    variant?: ButtonVariant;
    size?: ButtonSize;
    loading?: boolean;
    disabled?: boolean;
    icon?: string;
    iconRight?: string;
    fullWidth?: boolean;
    style?: ViewStyle;
    textStyle?: TextStyle;
}

const VARIANT: Record<ButtonVariant, { bg: string; text: string; border?: string }> = {
    primary: { bg: APP_COLORS.primary, text: '#FFFFFF' },
    secondary: { bg: '#F3F4F6', text: APP_COLORS.text },
    danger: { bg: APP_COLORS.danger, text: '#FFFFFF' },
    success: { bg: APP_COLORS.success, text: '#FFFFFF' },
    ghost: { bg: 'transparent', text: APP_COLORS.primary },
    outline: { bg: 'transparent', text: APP_COLORS.primary, border: APP_COLORS.primary },
};

const SIZE: Record<ButtonSize, { pv: number; ph: number; fs: number; r: number }> = {
    sm: { pv: 8, ph: 14, fs: 13, r: 8 },
    md: { pv: 12, ph: 20, fs: 15, r: 10 },
    lg: { pv: 16, ph: 24, fs: 16, r: 12 },
};

export default function Button({
    label, onPress,
    variant = 'primary', size = 'md',
    loading = false, disabled = false,
    icon, iconRight, fullWidth = false,
    style, textStyle,
}: ButtonProps) {
    const v = VARIANT[variant];
    const s = SIZE[size];
    const off = disabled || loading;

    return (
        <TouchableOpacity
            style={[{
                alignItems: 'center', justifyContent: 'center',
                backgroundColor: off ? '#D1D5DB' : v.bg,
                borderWidth: v.border ? 1.5 : 0,
                borderColor: v.border ?? 'transparent',
                borderRadius: s.r,
                paddingVertical: s.pv,
                paddingHorizontal: s.ph,
                width: fullWidth ? '100%' : undefined,
                opacity: off ? 0.7 : 1,
            }, style]}
            onPress={onPress}
            disabled={off}
            activeOpacity={0.85}
        >
            {loading ? (
                <ActivityIndicator size="small"
                    color={variant === 'ghost' || variant === 'outline' ? APP_COLORS.primary : '#FFFFFF'}
                />
            ) : (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    {icon && <Text style={{ fontSize: s.fs, lineHeight: 22 }}>{icon}</Text>}
                    <Text style={[{
                        fontFamily: FONTS.semiBold,
                        color: off ? '#9CA3AF' : v.text,
                        fontSize: s.fs,
                    }, textStyle]}>
                        {label}
                    </Text>
                    {iconRight && <Text style={{ fontSize: s.fs, lineHeight: 22 }}>{iconRight}</Text>}
                </View>
            )}
        </TouchableOpacity>
    );
}
