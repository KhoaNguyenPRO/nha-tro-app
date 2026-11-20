// src/screens/admin/tenants/TenantDetailScreen.tsx
// FIX: Query tenants theo userId field thay vì document ID

import React, { useEffect, useState } from 'react';
import {
    View, Text, ScrollView, StyleSheet,
    TouchableOpacity, ActivityIndicator,
    Image, Alert, Linking,
} from 'react-native';
import {
    doc, getDoc, getDocs, updateDoc, serverTimestamp,
    collection, query, where,
} from 'firebase/firestore';
import { format } from 'date-fns';

import { db } from '../../../config/firebase';
import { COLLECTIONS, APP_COLORS, FONTS } from '../../../config/constants';
import { Room, Contract } from '../../../types';
import { getActiveContractByRoom } from '../../../services/contract.service';

const STATUS_CFG: Record<string, { label: string; color: string; bg: string }> = {
    active: { label: 'Đang thuê', color: '#16A34A', bg: '#F0FDF4' },
    moved_out: { label: 'Đã rời', color: '#6B7280', bg: '#F3F4F6' },
    suspended: { label: 'Tạm ngưng', color: '#D97706', bg: '#FFFBEB' },
};

interface TenantData {
    tenantId: string;
    userId: string;
    roomId: string;
    buildingId: string;
    fullName: string;
    phone?: string;
    cccdNumber: string;
    cccdFrontUrl: string;
    cccdBackUrl: string;
    cccdIssuedDate: any;
    cccdIssuedPlace: string;
    permanentAddress: string;
    temporaryAddress: string;
    occupation: string;
    workplace: string;
    vehicleType: string;
    vehiclePlate: string;
    emergencyContact: string;
    emergencyPhone: string;
    moveInDate: any;
    moveOutDate: any;
    status: 'active' | 'moved_out' | 'suspended';
    note: string;
}

export default function TenantDetailScreen({ navigation, route }: any) {
    const { tenantId } = route.params; // tenantId = userId (UID từ Firebase Auth)

    const [tenant, setTenant] = useState<TenantData | null>(null);
    const [tenantDocId, setTenantDocId] = useState<string>('');
    const [room, setRoom] = useState<Room | null>(null);
    const [contract, setContract] = useState<Contract | null>(null);
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        (async () => {
            try {
                // ── FIX: Query tenants theo userId field ──────────
                const tenantQ = query(
                    collection(db, COLLECTIONS.TENANTS),
                    where('userId', '==', tenantId)
                );
                const tenantSnap = await getDocs(tenantQ);

                let tenantData: TenantData | null = null;

                if (!tenantSnap.empty) {
                    // Có trong collection tenants
                    const d = tenantSnap.docs[0];
                    tenantData = { tenantId: d.id, ...d.data() } as TenantData;
                    setTenantDocId(d.id);
                } else {
                    // Fallback: lấy từ users collection
                    const userSnap = await getDoc(doc(db, COLLECTIONS.USERS, tenantId));
                    if (!userSnap.exists()) {
                        Alert.alert('Không tìm thấy', 'Người thuê không tồn tại.');
                        navigation.goBack();
                        return;
                    }
                    const u = userSnap.data();
                    tenantData = {
                        tenantId,
                        userId: tenantId,
                        roomId: u.roomId ?? '',
                        buildingId: u.buildingId ?? 'building_default',
                        fullName: u.displayName ?? u.fullName ?? 'Chưa cập nhật',
                        phone: u.phone ?? '',
                        cccdNumber: u.cccdNumber ?? '',
                        cccdFrontUrl: '',
                        cccdBackUrl: '',
                        cccdIssuedDate: null,
                        cccdIssuedPlace: '',
                        permanentAddress: '',
                        temporaryAddress: '',
                        occupation: u.occupation ?? '',
                        workplace: '',
                        vehicleType: '',
                        vehiclePlate: '',
                        emergencyContact: '',
                        emergencyPhone: '',
                        moveInDate: null,
                        moveOutDate: null,
                        status: u.status ?? 'active',
                        note: '',
                    };
                    setTenantDocId(''); // chưa có doc trong tenants
                }

                setTenant(tenantData);

                // Load phòng + hợp đồng
                if (tenantData.roomId) {
                    const roomSnap = await getDoc(doc(db, COLLECTIONS.ROOMS, tenantData.roomId));
                    if (roomSnap.exists()) setRoom({ roomId: roomSnap.id, ...roomSnap.data() } as Room);
                    const active = await getActiveContractByRoom(tenantData.roomId);
                    setContract(active);
                } else {
                    // Tìm hợp đồng theo tenantId
                    const cSnap = await getDocs(query(
                        collection(db, COLLECTIONS.CONTRACTS),
                        where('tenantId', '==', tenantId),
                        where('status', '==', 'active')
                    ));
                    if (!cSnap.empty) {
                        const c = { contractId: cSnap.docs[0].id, ...cSnap.docs[0].data() } as Contract;
                        setContract(c);
                        // Load phòng từ hợp đồng
                        if (c.roomId) {
                            const rSnap = await getDoc(doc(db, COLLECTIONS.ROOMS, c.roomId));
                            if (rSnap.exists()) setRoom({ roomId: rSnap.id, ...rSnap.data() } as Room);
                        }
                    }
                }
            } catch (err: any) {
                console.error('TenantDetail error:', err);
                Alert.alert('Lỗi', err.message);
            } finally {
                setIsLoading(false);
            }
        })();
    }, [tenantId]);

    const fmtDate = (ts: any): string => {
        if (!ts) return 'Chưa có';
        try { return format(ts?.toDate?.() ?? new Date(ts), 'dd/MM/yyyy'); }
        catch { return '---'; }
    };

    const callPhone = (phone: string) =>
        Linking.openURL(`tel:${phone}`).catch(() => Alert.alert('Lỗi', 'Không thể gọi.'));

    const handleEdit = () => {
        navigation.navigate('TenantEdit', { tenant, tenantDocId });
    };

    const changeStatus = () => {
        if (!tenant) return;
        Alert.alert('Đổi trạng thái', 'Chọn trạng thái mới:', [
            { text: '✅ Đang thuê', onPress: () => doUpdate('active') },
            { text: '🚪 Đã rời phòng', onPress: () => doUpdate('moved_out') },
            { text: '⏸️ Tạm ngưng', onPress: () => doUpdate('suspended') },
            { text: 'Hủy', style: 'cancel' },
        ]);
    };

    const doUpdate = async (status: TenantData['status']) => {
        if (!tenant || !tenantDocId) return;
        try {
            await updateDoc(doc(db, COLLECTIONS.TENANTS, tenantDocId), {
                status,
                ...(status === 'moved_out' && { moveOutDate: serverTimestamp() }),
                updatedAt: serverTimestamp(),
            });
            setTenant((prev) => prev ? { ...prev, status } : prev);
            Alert.alert('✅ Đã cập nhật');
        } catch (e: any) { Alert.alert('Lỗi', e.message); }
    };

    if (isLoading) return (
        <View style={styles.loadCenter}>
            <ActivityIndicator size="large" color={APP_COLORS.primary} />
            <Text style={styles.loadText}>Đang tải...</Text>
        </View>
    );

    if (!tenant) return null;

    const cfg = STATUS_CFG[tenant.status] ?? STATUS_CFG.active;
    const initials = tenant.fullName?.split(' ').slice(-2).map((w) => w?.[0]?.toUpperCase() ?? '').join('') ?? '?';

    const InfoRow = ({ label, value, onPress, highlight }: any) => (
        <TouchableOpacity style={styles.infoRow} onPress={onPress} disabled={!onPress} activeOpacity={onPress ? 0.7 : 1}>
            <Text style={styles.infoLabel}>{label}</Text>
            <Text style={[styles.infoValue, highlight && { color: APP_COLORS.primary }, onPress && { color: APP_COLORS.primary }]}>
                {value || 'Chưa có'}
            </Text>
        </TouchableOpacity>
    );

    const Section = ({ title, children }: any) => (
        <View style={styles.section}>
            <Text style={styles.sectionTitle}>{title}</Text>
            {children}
        </View>
    );

    return (
        <View style={{ flex: 1, backgroundColor: '#F9FAFB' }}>
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()}>
                    <Text style={styles.backBtn}>← Quay lại</Text>
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Thông tin người thuê</Text>
                <TouchableOpacity onPress={handleEdit}>
                    <Text style={styles.editBtn}>✏️ Sửa</Text>
                </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>

                {/* Hero */}
                <View style={styles.heroCard}>
                    <View style={styles.avatar}>
                        <Text style={styles.avatarText}>{initials}</Text>
                    </View>
                    <Text style={styles.heroName}>{tenant.fullName}</Text>
                    <TouchableOpacity style={[styles.statusBadge, { backgroundColor: cfg.bg }]} onPress={changeStatus}>
                        <Text style={[styles.statusText, { color: cfg.color }]}>{cfg.label}</Text>
                    </TouchableOpacity>
                    {room && (
                        <View style={styles.roomChip}>
                            <Text style={styles.roomChipText}>🚪 Phòng {room.roomNumber} · Tầng {room.floor}</Text>
                        </View>
                    )}
                    {tenant.phone ? (
                        <TouchableOpacity style={styles.callBtn} onPress={() => callPhone(tenant.phone!)}>
                            <Text style={styles.callBtnText}>📞 {tenant.phone}</Text>
                        </TouchableOpacity>
                    ) : null}
                </View>

                <Section title="👤 Thông tin cá nhân">
                    <InfoRow label="Họ và tên" value={tenant.fullName} />
                    <InfoRow label="Số CCCD" value={tenant.cccdNumber} />
                    <InfoRow label="Ngày cấp" value={fmtDate(tenant.cccdIssuedDate)} />
                    <InfoRow label="Nơi cấp" value={tenant.cccdIssuedPlace} />
                    <InfoRow label="Nghề nghiệp" value={tenant.occupation} />
                    <InfoRow label="Nơi làm" value={tenant.workplace} />
                    <InfoRow label="Số điện thoại" value={tenant.phone ?? ''}
                        onPress={() => tenant.phone && callPhone(tenant.phone)} />
                </Section>

                {(tenant.cccdFrontUrl || tenant.cccdBackUrl) && (
                    <Section title="🪪 Ảnh CCCD / CMND">
                        <View style={styles.cccdRow}>
                            {tenant.cccdFrontUrl ? (
                                <View style={styles.cccdBox}>
                                    <Text style={styles.cccdLabel}>Mặt trước</Text>
                                    <Image source={{ uri: tenant.cccdFrontUrl }} style={styles.cccdImg} resizeMode="cover" />
                                </View>
                            ) : null}
                            {tenant.cccdBackUrl ? (
                                <View style={styles.cccdBox}>
                                    <Text style={styles.cccdLabel}>Mặt sau</Text>
                                    <Image source={{ uri: tenant.cccdBackUrl }} style={styles.cccdImg} resizeMode="cover" />
                                </View>
                            ) : null}
                        </View>
                    </Section>
                )}

                <Section title="📍 Địa chỉ">
                    <InfoRow label="Thường trú" value={tenant.permanentAddress} />
                    <InfoRow label="Tạm trú" value={tenant.temporaryAddress} />
                </Section>

                <Section title="🏍️ Phương tiện">
                    <InfoRow label="Loại xe" value={tenant.vehicleType} />
                    <InfoRow label="Biển số" value={tenant.vehiclePlate} />
                </Section>

                <Section title="🆘 Liên hệ khẩn cấp">
                    <InfoRow label="Người liên hệ" value={tenant.emergencyContact} />
                    <InfoRow label="Số điện thoại" value={tenant.emergencyPhone}
                        onPress={() => tenant.emergencyPhone && callPhone(tenant.emergencyPhone)} />
                </Section>

                <Section title="📅 Thông tin thuê phòng">
                    <InfoRow label="Ngày vào" value={fmtDate(tenant.moveInDate)} />
                    <InfoRow label="Ngày rời" value={tenant.moveOutDate ? fmtDate(tenant.moveOutDate) : 'Chưa rời'} />
                    <InfoRow label="Trạng thái" value={cfg.label} highlight />
                </Section>

                {contract && (
                    <Section title="📋 Hợp đồng hiệu lực">
                        <InfoRow label="Mã HĐ" value={contract.contractCode} />
                        <InfoRow label="Bắt đầu" value={fmtDate(contract.startDate)} />
                        <InfoRow label="Kết thúc" value={fmtDate(contract.endDate)} />
                        <InfoRow label="Giá thuê" value={`${contract.monthlyRent.toLocaleString('vi-VN')}₫/tháng`} highlight />
                        <InfoRow label="Tiền cọc" value={`${contract.depositAmount.toLocaleString('vi-VN')}₫`} />
                        <InfoRow label="Ngày đóng tiền" value={`Ngày ${contract.paymentDueDay} hàng tháng`} />
                        <InfoRow label="Giá điện" value={`${contract.electricPrice.toLocaleString('vi-VN')}₫/kWh`} />
                        <InfoRow label="Giá nước" value={`${contract.waterPrice.toLocaleString('vi-VN')}₫/m³`} />
                    </Section>
                )}

                {room && (
                    <Section title="🚪 Phòng đang thuê">
                        <InfoRow label="Số phòng" value={`Phòng ${room.roomNumber}`} />
                        <InfoRow label="Tầng" value={`Tầng ${room.floor}`} />
                        <InfoRow label="Diện tích" value={`${room.area} m²`} />
                        <InfoRow label="Giá thuê" value={`${room.monthlyRent.toLocaleString('vi-VN')}₫/tháng`} highlight />
                        <TouchableOpacity style={[styles.linkBtn, { backgroundColor: '#F3F4F6' }]}
                            onPress={() => navigation.navigate('RoomDetail', { roomId: room.roomId })}>
                            <Text style={[styles.linkBtnText, { color: APP_COLORS.text }]}>Xem chi tiết phòng →</Text>
                        </TouchableOpacity>
                    </Section>
                )}

                {tenant.note ? (
                    <Section title="📝 Ghi chú">
                        <Text style={styles.noteText}>{tenant.note}</Text>
                    </Section>
                ) : null}

                <View style={styles.actionRow}>
                    <TouchableOpacity style={styles.btnPrimary}
                        onPress={() => navigation.navigate('InvoiceGenerate', { roomId: tenant.roomId ?? room?.roomId })}>
                        <Text style={styles.btnPrimaryText}>📄 Tạo hóa đơn</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.btnSecondary}
                        onPress={() => navigation.navigate('ContractForm', { roomId: tenant.roomId ?? room?.roomId, buildingId: tenant.buildingId })}>
                        <Text style={styles.btnSecondaryText}>📋 Tạo HĐ mới</Text>
                    </TouchableOpacity>
                </View>

            </ScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    loadCenter: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 12 },
    loadText: { fontSize: 14, color: APP_COLORS.textMuted },
    header: {
        flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
        backgroundColor: '#FFFFFF', paddingHorizontal: 16,
        paddingTop: 56, paddingBottom: 14,
        borderBottomWidth: 1, borderBottomColor: '#E5E7EB',
    },
    backBtn: { fontSize: 15, color: APP_COLORS.primary, fontFamily: FONTS.medium },
    headerTitle: { fontSize: 16, fontFamily: FONTS.bold, color: APP_COLORS.text },
    editBtn: { fontSize: 15, color: APP_COLORS.primary, fontFamily: FONTS.semiBold },
    content: { padding: 16, paddingBottom: 48 },
    heroCard: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 20, alignItems: 'center', marginBottom: 14, elevation: 3, gap: 8 },
    avatar: { width: 72, height: 72, borderRadius: 36, backgroundColor: APP_COLORS.primaryLight, justifyContent: 'center', alignItems: 'center', marginBottom: 4 },
    avatarText: { fontSize: 26, fontFamily: FONTS.bold, color: APP_COLORS.primary },
    heroName: { fontSize: 20, fontFamily: FONTS.bold, color: APP_COLORS.text, textAlign: 'center' },
    statusBadge: { borderRadius: 20, paddingHorizontal: 16, paddingVertical: 6 },
    statusText: { fontSize: 13, fontFamily: FONTS.bold },
    roomChip: { backgroundColor: '#F3F4F6', borderRadius: 20, paddingHorizontal: 14, paddingVertical: 6 },
    roomChipText: { fontSize: 13, color: APP_COLORS.text, fontFamily: FONTS.medium },
    callBtn: { backgroundColor: APP_COLORS.primaryLight, borderRadius: 20, paddingHorizontal: 20, paddingVertical: 8, borderWidth: 1, borderColor: APP_COLORS.primary },
    callBtnText: { fontSize: 14, color: APP_COLORS.primary, fontFamily: FONTS.semiBold },
    section: { backgroundColor: '#FFFFFF', borderRadius: 14, padding: 16, marginBottom: 14, elevation: 2 },
    sectionTitle: { fontSize: 14, fontFamily: FONTS.bold, color: APP_COLORS.text, marginBottom: 12, paddingLeft: 10, borderLeftWidth: 3, borderLeftColor: APP_COLORS.primary },
    infoRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', paddingVertical: 9, borderBottomWidth: 0.5, borderBottomColor: '#F3F4F6', gap: 8 },
    infoLabel: { fontSize: 13, color: APP_COLORS.textMuted, flex: 1 },
    infoValue: { fontSize: 13, fontFamily: FONTS.semiBold, color: APP_COLORS.text, flex: 1.5, textAlign: 'right' },
    cccdRow: { flexDirection: 'row', gap: 12 },
    cccdBox: { flex: 1 },
    cccdLabel: { fontSize: 12, color: APP_COLORS.textMuted, marginBottom: 6 },
    cccdImg: { width: '100%', height: 120, borderRadius: 8, backgroundColor: '#F3F4F6' },
    linkBtn: { marginTop: 12, alignItems: 'center', paddingVertical: 10, backgroundColor: APP_COLORS.primaryLight, borderRadius: 8, borderWidth: 1, borderColor: APP_COLORS.primary },
    linkBtnText: { fontSize: 13, color: APP_COLORS.primary, fontFamily: FONTS.semiBold },
    noteText: { fontSize: 14, color: APP_COLORS.text, lineHeight: 22 },
    actionRow: { flexDirection: 'row', gap: 12, marginTop: 4 },
    btnPrimary: { flex: 1, backgroundColor: APP_COLORS.primary, borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
    btnPrimaryText: { color: '#FFFFFF', fontSize: 14, fontFamily: FONTS.bold },
    btnSecondary: { flex: 1, backgroundColor: '#FFFFFF', borderRadius: 12, paddingVertical: 14, alignItems: 'center', borderWidth: 1, borderColor: '#E5E7EB' },
    btnSecondaryText: { color: APP_COLORS.text, fontSize: 14, fontFamily: FONTS.semiBold },
});
