// src/screens/tenant/ChangePasswordScreen.tsx
// Dùng được cho cả tenant và admin

import React, { useState } from 'react';
import {
    View, Text, TextInput, TouchableOpacity,
    StyleSheet, Alert, ActivityIndicator, ScrollView,
} from 'react-native';
import {
    EmailAuthProvider,
    reauthenticateWithCredential,
    updatePassword,
} from 'firebase/auth';

import { auth } from '../../config/firebase';
import { APP_COLORS, FONTS } from '../../config/constants';
import { useAppSelector } from '../../store';

export default function ChangePasswordScreen({ navigation }: any) {
    const { user } = useAppSelector((s) => s.auth);

    const [currentPw, setCurrentPw] = useState('');
    const [newPw, setNewPw] = useState('');
    const [confirmPw, setConfirmPw] = useState('');
    const [showCur, setShowCur] = useState(false);
    const [showNew, setShowNew] = useState(false);
    const [showCon, setShowCon] = useState(false);
    const [isSaving, setIsSaving] = useState(false);

    // Kiểm tra độ mạnh password
    const strength = (() => {
        if (newPw.length === 0) return null;
        if (newPw.length < 6) return { label: 'Quá ngắn', color: '#DC2626', pct: 25 };
        if (newPw.length < 8) return { label: 'Yếu', color: '#F97316', pct: 50 };
        if (!/[A-Z]/.test(newPw) || !/[0-9]/.test(newPw))
            return { label: 'Trung bình', color: '#D97706', pct: 75 };
        return { label: 'Mạnh', color: '#16A34A', pct: 100 };
    })();

    const handleChange = async () => {
        // Validate
        if (!currentPw.trim()) {
            Alert.alert('Thiếu thông tin', 'Nhập mật khẩu hiện tại.');
            return;
        }
        if (newPw.length < 6) {
            Alert.alert('Mật khẩu yếu', 'Mật khẩu mới phải có ít nhất 6 ký tự.');
            return;
        }
        if (newPw !== confirmPw) {
            Alert.alert('Không khớp', 'Mật khẩu mới và xác nhận không giống nhau.');
            return;
        }
        if (currentPw === newPw) {
            Alert.alert('Trùng mật khẩu', 'Mật khẩu mới phải khác mật khẩu hiện tại.');
            return;
        }

        const firebaseUser = auth.currentUser;
        if (!firebaseUser?.email) {
            Alert.alert('Lỗi', 'Không tìm thấy tài khoản hiện tại.');
            return;
        }

        setIsSaving(true);
        try {
            // Xác thực lại với mật khẩu cũ
            const credential = EmailAuthProvider.credential(
                firebaseUser.email,
                currentPw
            );
            await reauthenticateWithCredential(firebaseUser, credential);

            // Đổi mật khẩu
            await updatePassword(firebaseUser, newPw);

            Alert.alert(
                '✅ Thành công',
                'Mật khẩu đã được thay đổi. Vui lòng đăng nhập lại lần sau bằng mật khẩu mới.',
                [{ text: 'OK', onPress: () => navigation.goBack() }]
            );
        } catch (e: any) {
            let msg = e.message;
            if (e.code === 'auth/wrong-password' || e.code === 'auth/invalid-credential') {
                msg = 'Mật khẩu hiện tại không đúng. Vui lòng thử lại.';
            } else if (e.code === 'auth/too-many-requests') {
                msg = 'Quá nhiều lần thử. Vui lòng thử lại sau ít phút.';
            } else if (e.code === 'auth/weak-password') {
                msg = 'Mật khẩu mới quá yếu. Phải có ít nhất 6 ký tự.';
            }
            Alert.alert('❌ Lỗi', msg);
        } finally {
            setIsSaving(false);
        }
    };

    const PwInput = ({
        label, value, onChangeText, show, onToggle, placeholder,
    }: any) => (
        <View style={styles.fieldGroup}>
            <Text style={styles.label}>{label}</Text>
            <View style={styles.pwRow}>
                <TextInput
                    style={styles.pwInput}
                    value={value}
                    onChangeText={onChangeText}
                    secureTextEntry={!show}
                    placeholder={placeholder ?? '••••••••'}
                    placeholderTextColor={APP_COLORS.textMuted}
                    autoCapitalize="none"
                />
                <TouchableOpacity style={styles.eyeBtn} onPress={onToggle}>
                    <Text style={{ fontSize: 18 }}>{show ? '🙈' : '👁️'}</Text>
                </TouchableOpacity>
            </View>
        </View>
    );

    return (
        <View style={{ flex: 1, backgroundColor: '#F9FAFB' }}>
            {/* Header */}
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()}>
                    <Text style={styles.backBtn}>← Quay lại</Text>
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Đổi mật khẩu</Text>
                <View style={{ width: 70 }} />
            </View>

            <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">

                {/* Avatar + tên */}
                <View style={styles.userCard}>
                    <View style={styles.avatar}>
                        <Text style={styles.avatarText}>
                            {user?.displayName?.split(' ').slice(-2).map((w) => w[0]).join('').toUpperCase() ?? '?'}
                        </Text>
                    </View>
                    <View>
                        <Text style={styles.userName}>{user?.displayName}</Text>
                        <Text style={styles.userEmail}>{user?.email}</Text>
                    </View>
                </View>

                {/* Form */}
                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>🔒 Thay đổi mật khẩu</Text>

                    <PwInput
                        label="Mật khẩu hiện tại *"
                        value={currentPw}
                        onChangeText={setCurrentPw}
                        show={showCur}
                        onToggle={() => setShowCur(!showCur)}
                    />

                    <PwInput
                        label="Mật khẩu mới *"
                        value={newPw}
                        onChangeText={setNewPw}
                        show={showNew}
                        onToggle={() => setShowNew(!showNew)}
                        placeholder="Tối thiểu 6 ký tự"
                    />

                    {/* Thanh độ mạnh */}
                    {strength && (
                        <View style={styles.strengthBox}>
                            <View style={styles.strengthBarBg}>
                                <View style={[styles.strengthBarFill, {
                                    width: `${strength.pct}%` as any,
                                    backgroundColor: strength.color,
                                }]} />
                            </View>
                            <Text style={[styles.strengthLabel, { color: strength.color }]}>
                                {strength.label}
                            </Text>
                        </View>
                    )}

                    <PwInput
                        label="Xác nhận mật khẩu mới *"
                        value={confirmPw}
                        onChangeText={setConfirmPw}
                        show={showCon}
                        onToggle={() => setShowCon(!showCon)}
                        placeholder="Nhập lại mật khẩu mới"
                    />

                    {/* Khớp indicator */}
                    {confirmPw.length > 0 && (
                        <Text style={[styles.matchText, { color: newPw === confirmPw ? '#16A34A' : '#DC2626' }]}>
                            {newPw === confirmPw ? '✅ Mật khẩu khớp' : '❌ Mật khẩu không khớp'}
                        </Text>
                    )}
                </View>

                {/* Gợi ý */}
                <View style={styles.tipBox}>
                    <Text style={styles.tipTitle}>💡 Mật khẩu mạnh nên có:</Text>
                    <Text style={styles.tipText}>• Ít nhất 8 ký tự</Text>
                    <Text style={styles.tipText}>• Có chữ hoa (A–Z)</Text>
                    <Text style={styles.tipText}>• Có số (0–9)</Text>
                    <Text style={styles.tipText}>• Có ký tự đặc biệt (!@#$...)</Text>
                </View>

                {/* Nút đổi */}
                <TouchableOpacity
                    style={[styles.saveBtn, isSaving && styles.saveBtnOff]}
                    onPress={handleChange}
                    disabled={isSaving}
                >
                    {isSaving
                        ? <ActivityIndicator color="#fff" />
                        : <Text style={styles.saveBtnText}>🔒 Đổi mật khẩu</Text>
                    }
                </TouchableOpacity>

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

    userCard: {
        backgroundColor: '#FFFFFF', borderRadius: 14, padding: 16,
        flexDirection: 'row', alignItems: 'center', gap: 14,
        marginBottom: 16, elevation: 2,
    },
    avatar: {
        width: 52, height: 52, borderRadius: 26,
        backgroundColor: APP_COLORS.primary,
        justifyContent: 'center', alignItems: 'center',
    },
    avatarText: { fontSize: 20, fontFamily: FONTS.bold, color: '#FFFFFF' },
    userName: { fontSize: 16, fontFamily: FONTS.bold, color: APP_COLORS.text },
    userEmail: { fontSize: 13, color: APP_COLORS.textMuted, marginTop: 2 },

    section: { backgroundColor: '#FFFFFF', borderRadius: 14, padding: 16, marginBottom: 16, elevation: 2 },
    sectionTitle: {
        fontSize: 15, fontFamily: FONTS.bold, color: APP_COLORS.text,
        marginBottom: 16, paddingLeft: 10,
        borderLeftWidth: 3, borderLeftColor: APP_COLORS.primary,
    },

    fieldGroup: { marginBottom: 14 },
    label: { fontSize: 13, fontFamily: FONTS.semiBold, color: APP_COLORS.text, marginBottom: 6 },
    pwRow: {
        flexDirection: 'row', alignItems: 'center',
        borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 9,
        backgroundColor: '#FFFFFF', overflow: 'hidden',
    },
    pwInput: { flex: 1, paddingHorizontal: 12, paddingVertical: 11, fontSize: 14, color: APP_COLORS.text },
    eyeBtn: { padding: 12 },

    strengthBox: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 },
    strengthBarBg: { flex: 1, height: 6, backgroundColor: '#E5E7EB', borderRadius: 3, overflow: 'hidden' },
    strengthBarFill: { height: 6, borderRadius: 3 },
    strengthLabel: { fontSize: 12, fontFamily: FONTS.semiBold, width: 70 },

    matchText: { fontSize: 12, fontFamily: FONTS.semiBold, marginTop: -8, marginBottom: 8 },

    tipBox: {
        backgroundColor: '#FFFBEB', borderRadius: 12, padding: 14,
        marginBottom: 16, borderWidth: 1, borderColor: '#FDE68A', gap: 4,
    },
    tipTitle: { fontSize: 13, fontFamily: FONTS.bold, color: '#92400E', marginBottom: 6 },
    tipText: { fontSize: 12, color: '#78350F', lineHeight: 20 },

    saveBtn: { backgroundColor: APP_COLORS.primary, borderRadius: 14, paddingVertical: 16, alignItems: 'center', elevation: 2 },
    saveBtnOff: { backgroundColor: APP_COLORS.gray },
    saveBtnText: { color: '#FFFFFF', fontSize: 16, fontFamily: FONTS.bold },
});
