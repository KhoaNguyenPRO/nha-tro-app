// src/components/common/Input.tsx

import React, { useState } from 'react';
import {
    View, Text, TextInput, TouchableOpacity,
    StyleSheet, TextInputProps, ViewStyle,
} from 'react-native';
import { APP_COLORS, FONTS } from '../../config/constants';

interface InputProps extends TextInputProps {
    label?: string;
    error?: string;
    hint?: string;
    leftIcon?: string;
    rightIcon?: string;
    onRightPress?: () => void;
    required?: boolean;
    containerStyle?: ViewStyle;
    isPassword?: boolean;
}

export default function Input({
    label, error, hint,
    leftIcon, rightIcon, onRightPress,
    required = false,
    containerStyle,
    isPassword = false,
    ...props
}: InputProps) {
    const [showPass, setShowPass] = useState(false);
    const [focused, setFocused] = useState(false);

    const isPass = isPassword || props.secureTextEntry;

    return (
        <View style={[styles.container, containerStyle]}>

            {/* Label */}
            {label && (
                <View style={styles.labelRow}>
                    <Text style={styles.label}>{label}</Text>
                    {required && <Text style={styles.required}> *</Text>}
                </View>
            )}

            {/* Input box */}
            <View style={[
                styles.inputBox,
                focused && styles.inputBoxFocused,
                error && styles.inputBoxError,
            ]}>
                {leftIcon && (
                    <Text style={styles.leftIcon}>{leftIcon}</Text>
                )}

                <TextInput
                    style={styles.input}
                    placeholderTextColor={APP_COLORS.textMuted}
                    onFocus={() => setFocused(true)}
                    onBlur={() => setFocused(false)}
                    secureTextEntry={isPass && !showPass}
                    {...props}
                />

                {/* Nút eye cho password */}
                {isPass && (
                    <TouchableOpacity
                        onPress={() => setShowPass((v) => !v)}
                        hitSlop={{ top: 8, right: 8, bottom: 8, left: 8 }}
                    >
                        <Text style={styles.eyeIcon}>{showPass ? '🙈' : '👁️'}</Text>
                    </TouchableOpacity>
                )}

                {/* Icon phải tuỳ chỉnh */}
                {rightIcon && !isPass && (
                    <TouchableOpacity
                        onPress={onRightPress}
                        hitSlop={{ top: 8, right: 8, bottom: 8, left: 8 }}
                    >
                        <Text style={styles.rightIcon}>{rightIcon}</Text>
                    </TouchableOpacity>
                )}
            </View>

            {/* Error */}
            {error && (
                <Text style={styles.error}>⚠ {error}</Text>
            )}

            {/* Hint */}
            {hint && !error && (
                <Text style={styles.hint}>{hint}</Text>
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    container: { marginBottom: 14 },
    labelRow: { flexDirection: 'row', marginBottom: 6 },
    label: { fontSize: 13, fontFamily: FONTS.semiBold, color: APP_COLORS.text },
    required: { fontSize: 13, color: APP_COLORS.danger, fontFamily: FONTS.semiBold },
    inputBox: {
        flexDirection: 'row', alignItems: 'center',
        borderWidth: 1, borderColor: '#E5E7EB',
        borderRadius: 10, backgroundColor: '#FFFFFF',
        paddingHorizontal: 12,
    },
    inputBoxFocused: { borderColor: APP_COLORS.primary, borderWidth: 1.5 },
    inputBoxError: { borderColor: APP_COLORS.danger },
    input: {
        flex: 1, fontSize: 15,
        color: APP_COLORS.text,
        paddingVertical: 12,
    },
    leftIcon: { fontSize: 18, marginRight: 8 },
    eyeIcon: { fontSize: 18, marginLeft: 8 },
    rightIcon: { fontSize: 18, marginLeft: 8 },
    error: { fontSize: 12, color: APP_COLORS.danger, marginTop: 4 },
    hint: { fontSize: 12, color: APP_COLORS.textMuted, marginTop: 4 },
});
