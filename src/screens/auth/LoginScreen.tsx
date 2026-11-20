import React, { useState, useEffect } from 'react';
import {
    View, Text, TextInput, TouchableOpacity, StyleSheet,
    KeyboardAvoidingView, Platform, ScrollView, Alert,
} from 'react-native';
import { useForm, Controller } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import * as yup from 'yup';
import { sendPasswordResetEmail } from 'firebase/auth';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { useAppDispatch, useAppSelector } from '../../store';
import { loginUser, clearError } from '../../store/slices/authSlice';
import { auth } from '../../config/firebase';
import { APP_COLORS, FONTS } from '../../config/constants';

const loginSchema = yup.object({
    email: yup.string().email('Email không hợp lệ').required('Vui lòng nhập email'),
    password: yup.string().min(6, 'Tối thiểu 6 ký tự').required('Vui lòng nhập mật khẩu'),
});

type LoginForm = { email: string; password: string };
interface Props { navigation: NativeStackNavigationProp<any>; }

export default function LoginScreen({ navigation }: Props) {
    const dispatch = useAppDispatch();
    const { isLoading, error } = useAppSelector((s) => s.auth);
    const [showPwd, setShowPwd] = useState(false);
    const [sendingReset, setSendingReset] = useState(false);

    const { control, handleSubmit, formState: { errors }, getValues } = useForm<LoginForm>({
        resolver: yupResolver(loginSchema),
        defaultValues: { email: '', password: '' },
    });

    useEffect(() => {
        if (error) {
            Alert.alert('Đăng nhập thất bại', error, [
                { text: 'OK', onPress: () => dispatch(clearError()) },
            ]);
        }
    }, [error]);

    const onSubmit = (data: LoginForm) =>
        dispatch(loginUser({ email: data.email, password: data.password }));

    const handleForgotPassword = () => {
        const email = getValues('email');
        if (!email || !email.includes('@')) {
            Alert.alert('Quên mật khẩu', 'Nhập email trước rồi nhấn "Quên mật khẩu".'); return;
        }
        Alert.alert('Đặt lại mật khẩu', `Gửi link đến:\n${email}`, [
            { text: 'Hủy', style: 'cancel' },
            {
                text: 'Gửi', onPress: async () => {
                    setSendingReset(true);
                    try {
                        await sendPasswordResetEmail(auth, email);
                        Alert.alert('Đã gửi', `Kiểm tra hộp thư của ${email} (kể cả Spam).`);
                    } catch (e: any) {
                        Alert.alert('Lỗi', e.code === 'auth/user-not-found'
                            ? 'Email chưa đăng ký tài khoản.' : e.message);
                    } finally { setSendingReset(false); }
                }
            },
        ]);
    };

    return (
        <KeyboardAvoidingView
            style={styles.root}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
            <ScrollView
                contentContainerStyle={styles.scroll}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
            >
                {/* Phần trên — brand */}
                <View style={styles.brand}>
                    <View style={styles.iconBox}>
                        <Text style={styles.iconText}>K</Text>
                    </View>
                    <Text style={styles.appName}>K-Home</Text>
                    <Text style={styles.appTagline}>Hệ thống quản lý nhà trọ</Text>
                </View>

                {/* Card form */}
                <View style={styles.card}>
                    <Text style={styles.cardTitle}>Đăng nhập</Text>

                    {/* Email */}
                    <View style={styles.field}>
                        <Text style={styles.label}>Email</Text>
                        <Controller control={control} name="email"
                            render={({ field: { onChange, onBlur, value } }) => (
                                <TextInput
                                    style={[styles.input, errors.email && styles.inputErr]}
                                    placeholder="your@email.com"
                                    placeholderTextColor="#B0B7C3"
                                    keyboardType="email-address"
                                    autoCapitalize="none"
                                    autoCorrect={false}
                                    onBlur={onBlur}
                                    onChangeText={onChange}
                                    value={value}
                                />
                            )}
                        />
                        {errors.email && <Text style={styles.errMsg}>{errors.email.message}</Text>}
                    </View>

                    {/* Password */}
                    <View style={styles.field}>
                        <View style={styles.labelRow}>
                            <Text style={styles.label}>Mật khẩu</Text>
                            <TouchableOpacity onPress={handleForgotPassword} disabled={sendingReset}>
                                <Text style={styles.forgotLink}>
                                    {sendingReset ? 'Đang gửi...' : 'Quên mật khẩu?'}
                                </Text>
                            </TouchableOpacity>
                        </View>
                        <View>
                            <Controller control={control} name="password"
                                render={({ field: { onChange, onBlur, value } }) => (
                                    <TextInput
                                        style={[styles.input, styles.inputPwd, errors.password && styles.inputErr]}
                                        placeholder="••••••••"
                                        placeholderTextColor="#B0B7C3"
                                        secureTextEntry={!showPwd}
                                        onBlur={onBlur}
                                        onChangeText={onChange}
                                        value={value}
                                    />
                                )}
                            />
                            <TouchableOpacity style={styles.eyeBtn} onPress={() => setShowPwd(!showPwd)}>
                                <Text style={styles.eyeText}>{showPwd ? 'ẨN' : 'HIỆN'}</Text>
                            </TouchableOpacity>
                        </View>
                        {errors.password && <Text style={styles.errMsg}>{errors.password.message}</Text>}
                    </View>

                    {/* Submit */}
                    <TouchableOpacity
                        style={[styles.btn, isLoading && styles.btnOff]}
                        onPress={handleSubmit(onSubmit)}
                        disabled={isLoading}
                        activeOpacity={0.85}
                    >
                        <Text style={styles.btnText}>
                            {isLoading ? 'Đang đăng nhập...' : 'Đăng nhập'}
                        </Text>
                    </TouchableOpacity>

                    {/* Đăng ký */}
                    <View style={styles.registerRow}>
                        <Text style={styles.registerText}>Chưa có tài khoản? </Text>
                        <TouchableOpacity onPress={() => navigation.navigate('Register')}>
                            <Text style={styles.registerLink}>Đăng ký</Text>
                        </TouchableOpacity>
                    </View>
                </View>

                <Text style={styles.footer}>K-Home © 2026</Text>
            </ScrollView>
        </KeyboardAvoidingView>
    );
}

const styles = StyleSheet.create({
    root: { flex: 1, backgroundColor: '#F4F6FB' },
    scroll: { flexGrow: 1, paddingHorizontal: 24, paddingTop: 72, paddingBottom: 32 },

    brand: { alignItems: 'center', marginBottom: 36 },
    iconBox: {
        width: 64, height: 64, borderRadius: 18,
        backgroundColor: APP_COLORS.primary,
        justifyContent: 'center', alignItems: 'center',
        marginBottom: 12,
    },
    iconText: { fontSize: 28, fontFamily: FONTS.bold, color: '#fff' },
    appName: { fontSize: 24, fontFamily: FONTS.bold, color: '#1A2340', marginBottom: 4 },
    appTagline: { fontSize: 14, color: '#8896AB', fontFamily: FONTS.regular },

    card: {
        backgroundColor: '#fff',
        borderRadius: 20, padding: 24,
        borderWidth: 1, borderColor: '#E8ECF4',
        marginBottom: 24,
    },
    cardTitle: {
        fontSize: 20, fontFamily: FONTS.bold,
        color: '#1A2340', marginBottom: 24,
    },

    field: { marginBottom: 18 },
    labelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
    label: { fontSize: 14, fontFamily: FONTS.semiBold, color: '#3D4A5C' },
    forgotLink: { fontSize: 13, color: APP_COLORS.primary, fontFamily: FONTS.medium },

    input: {
        height: 50, borderWidth: 1, borderColor: '#DDE3EE',
        borderRadius: 12, paddingHorizontal: 16,
        fontSize: 15, color: '#1A2340',
        backgroundColor: '#FAFBFD',
        fontFamily: FONTS.regular,
    },
    inputPwd: { paddingRight: 64 },
    inputErr: { borderColor: APP_COLORS.danger, backgroundColor: '#FFF8F8' },
    errMsg: { fontSize: 12, color: APP_COLORS.danger, marginTop: 5, fontFamily: FONTS.regular },

    eyeBtn: { position: 'absolute', right: 14, top: 14 },
    eyeText: { fontSize: 11, fontFamily: FONTS.bold, color: '#8896AB', letterSpacing: 0.5 },

    btn: {
        height: 52, backgroundColor: APP_COLORS.primary,
        borderRadius: 14, justifyContent: 'center', alignItems: 'center',
        marginTop: 4, marginBottom: 16,
    },
    btnOff: { backgroundColor: '#B0B7C3' },
    btnText: { fontSize: 16, fontFamily: FONTS.bold, color: '#fff' },

    registerRow: { flexDirection: 'row', justifyContent: 'center' },
    registerText: { fontSize: 14, color: '#8896AB', fontFamily: FONTS.regular },
    registerLink: { fontSize: 14, color: APP_COLORS.primary, fontFamily: FONTS.semiBold },

    footer: { textAlign: 'center', fontSize: 12, color: '#B0B7C3', fontFamily: FONTS.regular },
});
