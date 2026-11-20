// src/screens/tenant/FeedbackScreen.tsx
// Tenant đánh giá phòng và dịch vụ

import React, { useState, useEffect } from 'react';
import {
    View, Text, TextInput, TouchableOpacity, StyleSheet,
    ScrollView, Alert, ActivityIndicator, Switch,
} from 'react-native';
import {
    collection, query, where, getDocs, addDoc, serverTimestamp,
} from 'firebase/firestore';

import { db } from '../../config/firebase';
import { COLLECTIONS, APP_COLORS, FONTS } from '../../config/constants';
import { useAppSelector } from '../../store';

const STAR_LABELS = ['', 'Rất tệ', 'Tệ', 'Bình thường', 'Tốt', 'Xuất sắc'];

function StarPicker({ value, onChange, label }: { value: number; onChange: (v: number) => void; label: string }) {
    return (
        <View style={spStyles.row}>
            <Text style={spStyles.label}>{label}</Text>
            <View style={spStyles.stars}>
                {[1, 2, 3, 4, 5].map((s) => (
                    <TouchableOpacity key={s} onPress={() => onChange(s)}>
                        <Text style={[spStyles.star, s <= value && spStyles.starActive]}>★</Text>
                    </TouchableOpacity>
                ))}
                {value > 0 && <Text style={spStyles.starLabel}>{STAR_LABELS[value]}</Text>}
            </View>
        </View>
    );
}
const spStyles = StyleSheet.create({
    row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 0.5, borderBottomColor: '#F3F4F6' },
    label: { fontSize: 13, color: APP_COLORS.text, fontFamily: FONTS.medium, flex: 1 },
    stars: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    star: { fontSize: 26, color: '#D1D5DB' },
    starActive: { color: '#F59E0B' },
    starLabel: { fontSize: 11, color: '#F59E0B', fontFamily: FONTS.semiBold, marginLeft: 4 },
});

export default function FeedbackScreen({ navigation }: any) {
    const { user } = useAppSelector((s) => s.auth);

    const [roomId, setRoomId] = useState('');
    const [buildingId, setBuildingId] = useState('building_default');
    const [loadingInfo, setLoadingInfo] = useState(true);
    const [isSaving, setIsSaving] = useState(false);

    const [rating, setRating] = useState(0);
    const [cleanlinessRating, setCleanlinessRating] = useState(0);
    const [serviceRating, setServiceRating] = useState(0);
    const [managementRating, setManagementRating] = useState(0);
    const [comment, setComment] = useState('');
    const [isAnonymous, setIsAnonymous] = useState(false);

    // Lấy roomId từ hợp đồng
    useEffect(() => {
        if (!user?.uid) return;
        (async () => {
            try {
                const snap = await getDocs(query(
                    collection(db, COLLECTIONS.CONTRACTS),
                    where('tenantId', '==', user.uid),
                    where('status', '==', 'active')
                ));
                if (!snap.empty) {
                    const c = snap.docs[0].data();
                    setRoomId(c.roomId ?? '');
                    setBuildingId(c.buildingId ?? 'building_default');
                }
            } catch (e) { console.error(e); }
            finally { setLoadingInfo(false); }
        })();
    }, [user?.uid]);

    const avgRating = () => {
        const vals = [rating, cleanlinessRating, serviceRating, managementRating].filter((v) => v > 0);
        if (!vals.length) return 0;
        return Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10;
    };

    const handleSubmit = async () => {
        if (rating === 0) { Alert.alert('Thiếu đánh giá', 'Vui lòng chọn số sao tổng thể.'); return; }
        if (!comment.trim()) { Alert.alert('Thiếu nhận xét', 'Vui lòng nhập nhận xét của bạn.'); return; }

        setIsSaving(true);
        try {
            await addDoc(collection(db, 'feedback'), {
                userId: user!.uid,
                roomId,
                buildingId,
                tenantId: user!.uid,
                rating,
                cleanlinessRating,
                serviceRating,
                managementRating,
                comment: comment.trim(),
                images: [],
                isAnonymous,
                isApproved: false,
                approvedBy: '',
                createdAt: serverTimestamp(),
            });
            Alert.alert('✅ Cảm ơn bạn!', 'Đánh giá của bạn đã được ghi nhận.', [
                { text: 'OK', onPress: () => navigation.goBack() },
            ]);
        } catch (e: any) {
            Alert.alert('❌ Lỗi', e.message);
        } finally {
            setIsSaving(false);
        }
    };

    if (loadingInfo) return <View style={styles.loadCenter}><ActivityIndicator color={APP_COLORS.primary} /></View>;

    return (
        <View style={{ flex: 1, backgroundColor: '#F9FAFB' }}>
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()}>
                    <Text style={styles.backBtn}>← Quay lại</Text>
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Đánh giá phòng</Text>
                <View style={{ width: 70 }} />
            </View>

            <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">

                {/* Hero */}
                <View style={styles.heroCard}>
                    <Text style={styles.heroEmoji}>⭐</Text>
                    <Text style={styles.heroTitle}>Chia sẻ trải nghiệm của bạn</Text>
                    <Text style={styles.heroSub}>Đánh giá giúp cải thiện chất lượng dịch vụ</Text>
                    {avgRating() > 0 && (
                        <View style={styles.avgBadge}>
                            <Text style={styles.avgText}>Trung bình: {avgRating()} ⭐</Text>
                        </View>
                    )}
                </View>

                {/* Đánh giá sao */}
                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>⭐ Đánh giá chi tiết</Text>
                    <StarPicker label="Tổng thể *" value={rating} onChange={setRating} />
                    <StarPicker label="Sạch sẽ" value={cleanlinessRating} onChange={setCleanlinessRating} />
                    <StarPicker label="Dịch vụ" value={serviceRating} onChange={setServiceRating} />
                    <StarPicker label="Quản lý" value={managementRating} onChange={setManagementRating} />
                </View>

                {/* Nhận xét */}
                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>💬 Nhận xét</Text>
                    <TextInput
                        style={styles.commentInput}
                        value={comment}
                        onChangeText={setComment}
                        placeholder="Chia sẻ cảm nhận của bạn về phòng và dịch vụ..."
                        placeholderTextColor={APP_COLORS.textMuted}
                        multiline
                        numberOfLines={5}
                        textAlignVertical="top"
                        maxLength={500}
                    />
                    <Text style={styles.charCount}>{comment.length}/500</Text>
                </View>

                {/* Ẩn danh */}
                <View style={styles.section}>
                    <View style={styles.switchRow}>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.switchLabel}>Đánh giá ẩn danh</Text>
                            <Text style={styles.switchSub}>Không hiển thị tên của bạn</Text>
                        </View>
                        <Switch
                            value={isAnonymous}
                            onValueChange={setIsAnonymous}
                            trackColor={{ false: '#E5E7EB', true: APP_COLORS.primary }}
                            thumbColor="#FFFFFF"
                        />
                    </View>
                </View>

                {/* Nút gửi */}
                <TouchableOpacity
                    style={[styles.submitBtn, isSaving && { opacity: 0.6 }]}
                    onPress={handleSubmit}
                    disabled={isSaving}
                >
                    {isSaving
                        ? <ActivityIndicator color="#fff" />
                        : <Text style={styles.submitBtnText}>⭐ Gửi đánh giá</Text>
                    }
                </TouchableOpacity>

            </ScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    loadCenter: { flex: 1, justifyContent: 'center', alignItems: 'center' },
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
        backgroundColor: '#FFFBEB', borderRadius: 16, padding: 20,
        alignItems: 'center', marginBottom: 14,
        borderWidth: 1, borderColor: '#FDE68A',
    },
    heroEmoji: { fontSize: 40, marginBottom: 8 },
    heroTitle: { fontSize: 18, fontFamily: FONTS.bold, color: APP_COLORS.text, marginBottom: 4 },
    heroSub: { fontSize: 13, color: APP_COLORS.textMuted, textAlign: 'center' },
    avgBadge: { backgroundColor: '#F59E0B', borderRadius: 20, paddingHorizontal: 16, paddingVertical: 6, marginTop: 10 },
    avgText: { fontSize: 14, fontFamily: FONTS.bold, color: '#FFFFFF' },

    section: { backgroundColor: '#FFFFFF', borderRadius: 14, padding: 16, marginBottom: 12, elevation: 2 },
    sectionTitle: {
        fontSize: 14, fontFamily: FONTS.bold, color: APP_COLORS.text,
        marginBottom: 12, paddingLeft: 10,
        borderLeftWidth: 3, borderLeftColor: '#F59E0B',
    },

    commentInput: {
        borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 10,
        padding: 12, fontSize: 14, color: APP_COLORS.text,
        minHeight: 110, backgroundColor: '#FAFAFA',
    },
    charCount: { fontSize: 11, color: APP_COLORS.textMuted, textAlign: 'right', marginTop: 4 },

    switchRow: { flexDirection: 'row', alignItems: 'center' },
    switchLabel: { fontSize: 14, fontFamily: FONTS.semiBold, color: APP_COLORS.text },
    switchSub: { fontSize: 12, color: APP_COLORS.textMuted, marginTop: 2 },

    submitBtn: { backgroundColor: '#F59E0B', borderRadius: 14, paddingVertical: 16, alignItems: 'center', elevation: 2 },
    submitBtnText: { color: '#FFFFFF', fontSize: 16, fontFamily: FONTS.bold },
});
