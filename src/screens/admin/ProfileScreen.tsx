// src/screens/admin/ProfileScreen.tsx

import React, { useState } from 'react';
import {
    View, Text, ScrollView, StyleSheet,
    TouchableOpacity, Alert, Switch,
    ActivityIndicator,
} from 'react-native';
import { useAppDispatch, useAppSelector } from '../../store';
import { logoutUser } from '../../store/slices/authSlice';
import { APP_COLORS, FONTS } from '../../config/constants';
import { logout } from '../../services/auth.service';

export default function ProfileScreen({ navigation }: any) {
    const dispatch = useAppDispatch();
    const { user } = useAppSelector((s) => s.auth);
    const [isLoggingOut, setIsLoggingOut] = useState(false);
    const [notiEnabled, setNotiEnabled] = useState(true);

    // ── Đăng xuất ────────────────────────────────────────
    const handleLogout = () => {
        Alert.alert(
            'Đăng xuất',
            'Bạn có chắc muốn đăng xuất không?',
            [
                { text: 'Hủy', style: 'cancel' },
                {
                    text: 'Đăng xuất',
                    style: 'destructive',
                    onPress: async () => {
                        setIsLoggingOut(true);
                        try {
                            await logout();
                            dispatch(logoutUser());
                        } catch (e: any) {
                            Alert.alert('Lỗi', e.message);
                        } finally {
                            setIsLoggingOut(false);
                        }
                    },
                },
            ]
        );
    };

    // Avatar chữ cái
    const initials = user?.displayName
        ?.split(' ')
        .slice(-2)
        .map((w) => w[0]?.toUpperCase())
        .join('') ?? 'A';

    const roleLabel = {
        admin: '👑 Quản trị viên',
        owner: '🏠 Chủ nhà trọ',
        tenant: '👤 Người thuê',
    }[user?.role ?? 'admin'] ?? '👤';

    // ── Row thông tin ─────────────────────────────────────
    const InfoRow = ({ icon, label, value }: {
        icon: string; label: string; value: string;
    }) => (
        <View style={styles.infoRow}>
            <Text style={styles.infoIcon}>{icon}</Text>
            <View style={{ flex: 1 }}>
                <Text style={styles.infoLabel}>{label}</Text>
                <Text style={styles.infoValue}>{value || 'Chưa cập nhật'}</Text>
            </View>
        </View>
    );

    // ── Menu item ─────────────────────────────────────────
    const MenuItem = ({
        icon, label, onPress, danger, rightEl,
    }: {
        icon: string; label: string; onPress: () => void;
        danger?: boolean; rightEl?: React.ReactNode;
    }) => (
        <TouchableOpacity style={styles.menuItem} onPress={onPress} activeOpacity={0.7}>
            <Text style={styles.menuIcon}>{icon}</Text>
            <Text style={[styles.menuLabel, danger && { color: APP_COLORS.danger }]}>
                {label}
            </Text>
            {rightEl ?? <Text style={styles.menuArrow}>›</Text>}
        </TouchableOpacity>
    );

    return (
        <View style={{ flex: 1, backgroundColor: '#F9FAFB' }}>

            {/* Header */}
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()}>
                    <Text style={styles.backBtn}>← Quay lại</Text>
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Tài khoản</Text>
                <View style={{ width: 70 }} />
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>

                {/* ── Hero avatar ────────────────────────────── */}
                <View style={styles.heroCard}>
                    <View style={styles.avatar}>
                        <Text style={styles.avatarText}>{initials}</Text>
                    </View>
                    <Text style={styles.heroName}>{user?.displayName ?? 'Admin'}</Text>
                    <View style={styles.roleBadge}>
                        <Text style={styles.roleBadgeText}>{roleLabel}</Text>
                    </View>
                    <Text style={styles.heroEmail}>{user?.email}</Text>
                </View>

                {/* ── Thông tin cá nhân ─────────────────────── */}
                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>👤 Thông tin cá nhân</Text>
                    <InfoRow icon="📛" label="Họ và tên" value={user?.displayName ?? ''} />
                    <InfoRow icon="📧" label="Email" value={user?.email ?? ''} />
                    <InfoRow icon="📱" label="Số điện thoại" value={user?.phone ?? ''} />
                    <InfoRow icon="🪪" label="UID" value={user?.uid ?? ''} />
                </View>

                {/* ── Cài đặt ───────────────────────────────── */}
                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>⚙️ Cài đặt</Text>

                    <View style={styles.menuItem}>
                        <Text style={styles.menuIcon}>🔔</Text>
                        <Text style={styles.menuLabel}>Thông báo</Text>
                        <Switch
                            value={notiEnabled}
                            onValueChange={setNotiEnabled}
                            trackColor={{ false: '#E5E7EB', true: APP_COLORS.primary }}
                            thumbColor="#FFFFFF"
                        />
                    </View>

                    <MenuItem
                        icon="🔒"
                        label="Đổi mật khẩu"
                        onPress={() => navigation.navigate('ChangePassword')}
                    />

                    <MenuItem
                        icon="🏢"
                        label="Thông tin tòa nhà"
                        onPress={() => Alert.alert('Sắp ra mắt', 'Tính năng quản lý thông tin tòa nhà.')}
                    />

                    <MenuItem icon="💬" label="Chat"
                        onPress={() => navigation.navigate('ChatList')} />

                    <MenuItem
                        icon="📊"
                        label="Xem thống kê"
                        onPress={() => navigation.navigate('Statistics')}
                    />
                </View>


                {/* ── Thông tin app ─────────────────────────── */}
                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>ℹ️ Về ứng dụng</Text>
                    <InfoRow icon="📱" label="Phiên bản" value="1.0.0" />
                    <InfoRow icon="🏗️" label="Xây dựng" value="Expo SDK 54" />
                    <InfoRow icon="☁️" label="Backend" value="Firebase / Firestore" />
                    <InfoRow icon="🤖" label="AI" value="Claude API (Anthropic)" />
                </View>

                {/* ── Nút đăng xuất ─────────────────────────── */}
                <View style={styles.logoutSection}>
                    <TouchableOpacity
                        style={[styles.logoutBtn, isLoggingOut && styles.logoutBtnOff]}
                        onPress={handleLogout}
                        disabled={isLoggingOut}
                    >
                        {isLoggingOut ? (
                            <ActivityIndicator color="#FFFFFF" />
                        ) : (
                            <>
                                <Text style={styles.logoutIcon}>🚪</Text>
                                <Text style={styles.logoutText}>Đăng xuất</Text>
                            </>
                        )}
                    </TouchableOpacity>

                    <Text style={styles.footerNote}>
                        Quản Lý Nhà Trọ © 2026
                    </Text>
                </View>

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

    heroCard: {
        backgroundColor: APP_COLORS.primary,
        paddingVertical: 32, paddingHorizontal: 16,
        alignItems: 'center', gap: 8,
    },
    avatar: {
        width: 80, height: 80, borderRadius: 40,
        backgroundColor: 'rgba(255,255,255,0.25)',
        justifyContent: 'center', alignItems: 'center',
        marginBottom: 4,
        borderWidth: 3, borderColor: 'rgba(255,255,255,0.5)',
    },
    avatarText: { fontSize: 30, fontFamily: FONTS.bold, color: '#FFFFFF' },
    heroName: { fontSize: 22, fontFamily: FONTS.bold, color: '#FFFFFF' },
    roleBadge: {
        backgroundColor: 'rgba(255,255,255,0.2)',
        borderRadius: 20, paddingHorizontal: 16, paddingVertical: 5,
    },
    roleBadgeText: { fontSize: 13, color: '#FFFFFF', fontFamily: FONTS.semiBold },
    heroEmail: { fontSize: 13, color: 'rgba(255,255,255,0.8)' },

    section: {
        backgroundColor: '#FFFFFF', margin: 16, marginBottom: 0,
        borderRadius: 14, padding: 16, elevation: 2,
    },
    sectionTitle: {
        fontSize: 14, fontFamily: FONTS.bold, color: APP_COLORS.text,
        marginBottom: 12, paddingLeft: 10,
        borderLeftWidth: 3, borderLeftColor: APP_COLORS.primary,
    },

    infoRow: {
        flexDirection: 'row', alignItems: 'center', gap: 12,
        paddingVertical: 10, borderBottomWidth: 0.5, borderBottomColor: '#F3F4F6',
    },
    infoIcon: { fontSize: 18, width: 24 },
    infoLabel: { fontSize: 11, color: APP_COLORS.textMuted },
    infoValue: { fontSize: 14, fontFamily: FONTS.semiBold, color: APP_COLORS.text, marginTop: 1 },

    menuItem: {
        flexDirection: 'row', alignItems: 'center', gap: 12,
        paddingVertical: 14, borderBottomWidth: 0.5, borderBottomColor: '#F3F4F6',
    },
    menuIcon: { fontSize: 20, width: 28 },
    menuLabel: { flex: 1, fontSize: 15, color: APP_COLORS.text, fontFamily: FONTS.medium },
    menuArrow: { fontSize: 22, color: APP_COLORS.textMuted },

    logoutSection: { margin: 16, marginTop: 20, gap: 14 },
    logoutBtn: {
        backgroundColor: APP_COLORS.danger,
        borderRadius: 14, paddingVertical: 16,
        flexDirection: 'row', justifyContent: 'center',
        alignItems: 'center', gap: 10,
        elevation: 2,
    },
    logoutBtnOff: { backgroundColor: APP_COLORS.gray },
    logoutIcon: { fontSize: 20 },
    logoutText: { color: '#FFFFFF', fontSize: 17, fontFamily: FONTS.bold },

    footerNote: {
        textAlign: 'center', fontSize: 12,
        color: APP_COLORS.textMuted, marginBottom: 20,
    },
});
