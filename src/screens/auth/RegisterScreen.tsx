import React, { useEffect } from 'react';
import {
    View, Text, TextInput, TouchableOpacity,
    StyleSheet, KeyboardAvoidingView, Platform,
    ScrollView, Alert,
} from 'react-native';
import { useForm, Controller } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import * as yup from 'yup';

import { useAppDispatch, useAppSelector } from '../../store';
import { registerTenant, clearError } from '../../store/slices/authSlice';
import { APP_COLORS, FONTS } from '../../config/constants';

const registerSchema = yup.object({
    displayName: yup.string().min(2, 'Tên ít nhất 2 ký tự').required('Nhập họ tên'),
    phone: yup.string().matches(/^(0|\+84)\d{9}$/, 'Số điện thoại không hợp lệ').required('Nhập SĐT'),
    email: yup.string().email('Email không hợp lệ').required('Nhập email'),
    password: yup.string().min(6, 'Tối thiểu 6 ký tự').required('Nhập mật khẩu'),
    confirmPassword: yup.string()
        .oneOf([yup.ref('password')], 'Mật khẩu xác nhận không khớp')
        .required('Nhập lại mật khẩu'),
});

type RegisterForm = {
    displayName: string;
    phone: string;
    email: string;
    password: string;
    confirmPassword: string;
};

export default function RegisterScreen({ navigation }: any) {
    const dispatch = useAppDispatch();
    const { isLoading, error } = useAppSelector((s) => s.auth);

    const { control, handleSubmit, formState: { errors } } = useForm<RegisterForm>({
        resolver: yupResolver(registerSchema),
    });

    useEffect(() => {
        if (error) {
            Alert.alert('Đăng ký thất bại', error, [
                { text: 'OK', onPress: () => dispatch(clearError()) },
            ]);
        }
    }, [error]);

    const onSubmit = (data: RegisterForm) => {
        dispatch(registerTenant({
            email: data.email,
            password: data.password,
            displayName: data.displayName,
            phone: data.phone,
        }));
    };

    const fields: Array<{
        name: keyof RegisterForm;
        label: string;
        placeholder: string;
        secure?: boolean;
        keyboard?: any;
    }> = [
            { name: 'displayName', label: 'Họ và tên', placeholder: 'Nguyễn Văn A' },
            { name: 'phone', label: 'Số điện thoại', placeholder: '0901234567', keyboard: 'phone-pad' },
            { name: 'email', label: 'Email', placeholder: 'email@example.com', keyboard: 'email-address' },
            { name: 'password', label: 'Mật khẩu', placeholder: 'Tối thiểu 6 ký tự', secure: true },
            { name: 'confirmPassword', label: 'Xác nhận mật khẩu', placeholder: 'Nhập lại mật khẩu', secure: true },
        ];

    return (
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
            <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
                <View style={styles.header}>
                    <Text style={styles.title}>Tạo tài khoản</Text>
                    <Text style={styles.subtitle}>Đăng ký để xem hóa đơn và thanh toán</Text>
                </View>

                <View style={styles.form}>
                    {fields.map((f) => (
                        <View key={f.name} style={styles.fieldGroup}>
                            <Text style={styles.label}>{f.label}</Text>
                            <Controller
                                control={control}
                                name={f.name}
                                render={({ field: { onChange, onBlur, value } }) => (
                                    <TextInput
                                        style={[styles.input, errors[f.name] && styles.inputError]}
                                        placeholder={f.placeholder}
                                        placeholderTextColor={APP_COLORS.textMuted}
                                        secureTextEntry={f.secure}
                                        keyboardType={f.keyboard || 'default'}
                                        autoCapitalize="none"
                                        onBlur={onBlur}
                                        onChangeText={onChange}
                                        value={value}
                                    />
                                )}
                            />
                            {errors[f.name] && (
                                <Text style={styles.errorText}>{errors[f.name]?.message}</Text>
                            )}
                        </View>
                    ))}

                    <TouchableOpacity
                        style={[styles.btnPrimary, isLoading && styles.btnDisabled]}
                        onPress={handleSubmit(onSubmit)}
                        disabled={isLoading}
                    >
                        <Text style={styles.btnPrimaryText}>
                            {isLoading ? 'Đang tạo tài khoản...' : 'Đăng ký'}
                        </Text>
                    </TouchableOpacity>

                    <View style={styles.loginRow}>
                        <Text style={styles.loginText}>Đã có tài khoản? </Text>
                        <TouchableOpacity onPress={() => navigation.goBack()}>
                            <Text style={styles.loginLink}>Đăng nhập</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </ScrollView>
        </KeyboardAvoidingView>
    );
}

const styles = StyleSheet.create({
    container: { flexGrow: 1, backgroundColor: APP_COLORS.grayLight, padding: 24 },
    header: { alignItems: 'center', marginBottom: 24, marginTop: 20 },
    title: { fontSize: 24, fontFamily: FONTS.bold, color: APP_COLORS.text },
    subtitle: { fontSize: 13, color: APP_COLORS.textMuted, marginTop: 4, textAlign: 'center' },
    form: {
        backgroundColor: APP_COLORS.white, borderRadius: 16,
        padding: 24, elevation: 3, shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 8,
    },
    fieldGroup: { marginBottom: 14 },
    label: { fontSize: 14, fontFamily: FONTS.semiBold, color: APP_COLORS.text, marginBottom: 6 },
    input: {
        borderWidth: 1, borderColor: APP_COLORS.border, borderRadius: 10,
        paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, color: APP_COLORS.text,
    },
    inputError: { borderColor: APP_COLORS.danger },
    errorText: { fontSize: 12, color: APP_COLORS.danger, marginTop: 4 },
    btnPrimary: {
        backgroundColor: APP_COLORS.primary, borderRadius: 10,
        paddingVertical: 14, alignItems: 'center', marginTop: 8, marginBottom: 16,
    },
    btnDisabled: { backgroundColor: APP_COLORS.gray },
    btnPrimaryText: { color: APP_COLORS.white, fontSize: 16, fontFamily: FONTS.semiBold },
    loginRow: { flexDirection: 'row', justifyContent: 'center' },
    loginText: { color: APP_COLORS.textMuted, fontSize: 14 },
    loginLink: { color: APP_COLORS.primary, fontSize: 14, fontFamily: FONTS.semiBold },
});