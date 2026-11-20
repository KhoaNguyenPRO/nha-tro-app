// src/screens/tenant/ContractViewScreen.tsx

import React, { useEffect, useState } from 'react';
import {
    View, Text, ScrollView, StyleSheet,
    Image, TouchableOpacity, ActivityIndicator,
} from 'react-native';
import { format } from 'date-fns';
import { subscribeMyContract } from '../../services/contract.service';
import { useAppSelector } from '../../store';
import { Contract } from '../../types';
import { APP_COLORS, FONTS } from '../../config/constants';

export default function ContractViewScreen({ navigation }: any) {
    const { user } = useAppSelector((s) => s.auth);
    const [contract, setContract] = useState<Contract | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (!user) return;
        const unsub = subscribeMyContract(user.uid, (c) => {
            setContract(c);
            setLoading(false);
        });
        return () => unsub();
    }, [user]);

    const fmtDate = (ts: any) => {
        try {
            const d = ts?.toDate?.() ?? new Date(ts);
            return format(d, 'dd/MM/yyyy');
        } catch { return '---'; }
    };

    if (loading) return (
        <View style={styles.loadingCenter}>
            <ActivityIndicator color={APP_COLORS.primary} />
        </View>
    );

    if (!contract) return (
        <View style={styles.loadingCenter}>
            <Text style={{ fontSize: 48 }}>📋</Text>
            <Text style={styles.noContractText}>Chưa có hợp đồng</Text>
        </View>
    );

    const STATUS_LABEL: Record<string, { label: string; color: string }> = {
        active: { label: 'Đang hiệu lực', color: APP_COLORS.success },
        expired: { label: 'Hết hạn', color: APP_COLORS.textMuted },
        terminated: { label: 'Đã chấm dứt', color: APP_COLORS.danger },
        pending: { label: 'Chờ duyệt', color: APP_COLORS.warning },
    };
    const statusCfg = STATUS_LABEL[contract.status] ?? STATUS_LABEL.active;

    const InfoRow = ({ label, value }: { label: string; value: string }) => (
        <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>{label}</Text>
            <Text style={styles.infoValue}>{value}</Text>
        </View>
    );

    return (
        <View style={{ flex: 1, backgroundColor: '#F9FAFB' }}>
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()}>
                    <Text style={styles.backBtn}>← Quay lại</Text>
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Hợp đồng của tôi</Text>
                <View style={{ width: 70 }} />
            </View>

            <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>

                {/* Badge trạng thái */}
                <View style={styles.statusCard}>
                    <Text style={styles.contractCode}>{contract.contractCode}</Text>
                    <View style={[styles.statusBadge, { backgroundColor: statusCfg.color + '20' }]}>
                        <Text style={[styles.statusText, { color: statusCfg.color }]}>
                            {statusCfg.label}
                        </Text>
                    </View>
                </View>

                {/* Thông tin HĐ */}
                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>📋 Thông tin hợp đồng</Text>
                    <InfoRow label="Ngày bắt đầu" value={fmtDate(contract.startDate)} />
                    <InfoRow label="Ngày kết thúc" value={fmtDate(contract.endDate)} />
                    <InfoRow label="Giá thuê/tháng" value={`${contract.monthlyRent.toLocaleString('vi-VN')}₫`} />
                    <InfoRow label="Tiền cọc" value={`${contract.depositAmount.toLocaleString('vi-VN')}₫`} />
                    <InfoRow label="Ngày đóng tiền" value={`Mỗi tháng đóng trước ngày ${contract.paymentDueDay}`} />
                    <InfoRow label="Giá điện" value={`${contract.electricPrice.toLocaleString('vi-VN')}₫/kWh`} />
                    <InfoRow label="Giá nước" value={`${contract.waterPrice.toLocaleString('vi-VN')}₫/m³`} />
                </View>

                {/* Ảnh CCCD */}
                {(contract.cccdFrontUrl || contract.cccdBackUrl) && (
                    <View style={styles.section}>
                        <Text style={styles.sectionTitle}>🪪 Giấy tờ tùy thân</Text>
                        <View style={styles.cccdRow}>
                            {contract.cccdFrontUrl ? (
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.imgLabel}>Mặt trước</Text>
                                    <Image source={{ uri: contract.cccdFrontUrl }} style={styles.cccdImg} />
                                </View>
                            ) : null}
                            {contract.cccdBackUrl ? (
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.imgLabel}>Mặt sau</Text>
                                    <Image source={{ uri: contract.cccdBackUrl }} style={styles.cccdImg} />
                                </View>
                            ) : null}
                        </View>
                    </View>
                )}

                {/* Ảnh HĐ đã ký */}
                {contract.contractImageUrl ? (
                    <View style={styles.section}>
                        <Text style={styles.sectionTitle}>📝 Hợp đồng đã ký</Text>
                        <Image
                            source={{ uri: contract.contractImageUrl }}
                            style={styles.contractImg}
                            resizeMode="contain"
                        />
                    </View>
                ) : null}

                {/* Điều khoản */}
                {contract.terms ? (
                    <View style={styles.section}>
                        <Text style={styles.sectionTitle}>📜 Điều khoản</Text>
                        <Text style={styles.termsText}>{contract.terms}</Text>
                    </View>
                ) : null}

            </ScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    loadingCenter: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 12 },
    noContractText: { fontSize: 16, color: APP_COLORS.textMuted },
    header: {
        flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
        backgroundColor: '#fff', paddingHorizontal: 16,
        paddingTop: 56, paddingBottom: 14,
        borderBottomWidth: 1, borderBottomColor: '#E5E7EB',
    },
    backBtn: { fontSize: 15, color: APP_COLORS.primary },
    headerTitle: { fontSize: 17, fontFamily: FONTS.bold, color: APP_COLORS.text },
    content: { padding: 16, paddingBottom: 40 },
    statusCard: {
        backgroundColor: '#fff', borderRadius: 14, padding: 16,
        flexDirection: 'row', justifyContent: 'space-between',
        alignItems: 'center', marginBottom: 14, elevation: 2,
    },
    contractCode: { fontSize: 18, fontFamily: FONTS.bold, color: APP_COLORS.text },
    statusBadge: { borderRadius: 8, paddingHorizontal: 12, paddingVertical: 6 },
    statusText: { fontSize: 13, fontFamily: FONTS.bold },
    section: {
        backgroundColor: '#fff', borderRadius: 14, padding: 16,
        marginBottom: 14, elevation: 2,
    },
    sectionTitle: {
        fontSize: 14, fontFamily: FONTS.bold, color: APP_COLORS.text,
        marginBottom: 12, paddingLeft: 10,
        borderLeftWidth: 3, borderLeftColor: APP_COLORS.primary,
    },
    infoRow: {
        flexDirection: 'row', justifyContent: 'space-between',
        paddingVertical: 8, borderBottomWidth: 0.5, borderColor: '#F3F4F6',
    },
    infoLabel: { fontSize: 13, color: APP_COLORS.textMuted },
    infoValue: { fontSize: 13, fontFamily: FONTS.semiBold, color: APP_COLORS.text, flex: 1, textAlign: 'right' },
    cccdRow: { flexDirection: 'row', gap: 12 },
    imgLabel: { fontSize: 12, color: APP_COLORS.textMuted, marginBottom: 6 },
    cccdImg: { width: '100%', height: 110, borderRadius: 8, backgroundColor: '#F3F4F6' },
    contractImg: { width: '100%', height: 200, borderRadius: 10, backgroundColor: '#F3F4F6' },
    termsText: { fontSize: 13, color: APP_COLORS.text, lineHeight: 22 },
});