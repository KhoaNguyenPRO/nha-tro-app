// src/screens/tenant/TenantServiceScreen.tsx
// Tenant xem danh sách dịch vụ + gửi yêu cầu đăng ký

import React, { useEffect, useState } from 'react';
import {
    View, Text, FlatList, TouchableOpacity, StyleSheet,
    Alert, TextInput, Modal, ActivityIndicator,
} from 'react-native';
import {
    collection, query, where, onSnapshot,
    addDoc, serverTimestamp, getDocs,
} from 'firebase/firestore';

import { db } from '../../config/firebase';
import { APP_COLORS, FONTS } from '../../config/constants';
import { useAppSelector } from '../../store';

const BUILDING_ID = 'building_default';

interface Service {
    serviceId: string;
    name: string;
    icon: string;
    type: string;
    unit: string;
    unitPrice: number;
    description: string;
    isActive: boolean;
}

interface ServiceRequest {
    requestId: string;
    serviceId: string;
    serviceName: string;
    serviceIcon: string;
    status: 'pending' | 'approved' | 'rejected';
    note: string;
    createdAt: any;
}

const STATUS_CFG = {
    pending: { label: 'Chờ duyệt', color: '#D97706', bg: '#FFFBEB' },
    approved: { label: 'Đã duyệt', color: '#16A34A', bg: '#F0FDF4' },
    rejected: { label: 'Từ chối', color: '#DC2626', bg: '#FEF2F2' },
};

export default function TenantServiceScreen({ navigation, route }: any) {
    const { user } = useAppSelector((s) => s.auth);
    const roomId = route.params?.roomId ?? '';
    const buildingId = route.params?.buildingId ?? BUILDING_ID;

    const [services, setServices] = useState<Service[]>([]);
    const [requests, setRequests] = useState<ServiceRequest[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [tab, setTab] = useState<'services' | 'requests'>('services');

    // Modal yêu cầu
    const [showModal, setShowModal] = useState(false);
    const [selected, setSelected] = useState<Service | null>(null);
    const [note, setNote] = useState('');
    const [isSending, setIsSending] = useState(false);

    // Load dịch vụ
    useEffect(() => {
        const q = query(
            collection(db, 'services'),
            where('buildingId', '==', buildingId),
            where('isActive', '==', true)
        );
        const unsub = onSnapshot(q, (snap) => {
            setServices(snap.docs.map((d) => ({ serviceId: d.id, ...d.data() } as Service)));
            setIsLoading(false);
        });
        return () => unsub();
    }, []);

    // Load yêu cầu của tenant
    useEffect(() => {
        if (!user?.uid) return;
        const q = query(
            collection(db, 'service_requests'),
            where('tenantId', '==', user.uid)
        );
        const unsub = onSnapshot(q, (snap) => {
            setRequests(snap.docs
                .map((d) => ({ requestId: d.id, ...d.data() } as ServiceRequest))
                .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0))
            );
        });
        return () => unsub();
    }, [user?.uid]);

    const openRequest = (svc: Service) => {
        // Kiểm tra đã có yêu cầu pending chưa
        const existing = requests.find((r) => r.serviceId === svc.serviceId && r.status === 'pending');
        if (existing) {
            Alert.alert('Đã gửi yêu cầu', `Yêu cầu "${svc.name}" đang chờ duyệt.`);
            return;
        }
        setSelected(svc);
        setNote('');
        setShowModal(true);
    };

    const handleSendRequest = async () => {
        if (!selected || !user?.uid) return;
        setIsSending(true);
        try {
            await addDoc(collection(db, 'service_requests'), {
                tenantId: user.uid,
                roomId,
                buildingId,
                serviceId: selected.serviceId,
                serviceName: selected.name,
                serviceIcon: selected.icon,
                serviceType: selected.type,
                unitPrice: selected.unitPrice,
                unit: selected.unit,
                note: note.trim(),
                status: 'pending',
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
                processedBy: '',
                processNote: '',
            });
            setShowModal(false);
            Alert.alert('✅ Đã gửi yêu cầu', 'Chủ nhà sẽ xem xét và phản hồi sớm.');
            setTab('requests');
        } catch (e: any) {
            Alert.alert('Lỗi', e.message);
        } finally {
            setIsSending(false);
        }
    };

    const amtFmt = (n: number) => n.toLocaleString('vi-VN') + '₫';

    const TYPE_LABEL: Record<string, string> = {
        utility: 'Theo chỉ số',
        fixed: 'Cố định',
        usage: 'Theo lượt',
    };

    return (
        <View style={{ flex: 1, backgroundColor: '#F9FAFB' }}>
            {/* Header */}
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
                    <Text style={styles.backBtnText}>←</Text>
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Dịch vụ nhà trọ</Text>
                <View style={{ width: 36 }} />
            </View>

            {/* Tabs */}
            <View style={styles.tabs}>
                <TouchableOpacity
                    style={[styles.tab, tab === 'services' && styles.tabActive]}
                    onPress={() => setTab('services')}
                >
                    <Text style={[styles.tabText, tab === 'services' && styles.tabTextActive]}>
                        🛎️ Dịch vụ
                    </Text>
                </TouchableOpacity>
                <TouchableOpacity
                    style={[styles.tab, tab === 'requests' && styles.tabActive]}
                    onPress={() => setTab('requests')}
                >
                    <Text style={[styles.tabText, tab === 'requests' && styles.tabTextActive]}>
                        📋 Yêu cầu của tôi
                        {requests.filter((r) => r.status === 'pending').length > 0 && (
                            <Text style={styles.badge}>
                                {' '}({requests.filter((r) => r.status === 'pending').length})
                            </Text>
                        )}
                    </Text>
                </TouchableOpacity>
            </View>

            {isLoading ? (
                <View style={styles.loadCenter}>
                    <ActivityIndicator color={APP_COLORS.primary} />
                </View>
            ) : tab === 'services' ? (
                // ── Danh sách dịch vụ ──────────────────────
                <FlatList
                    data={services}
                    keyExtractor={(s) => s.serviceId}
                    contentContainerStyle={styles.list}
                    ListEmptyComponent={
                        <View style={styles.empty}>
                            <Text style={{ fontSize: 40 }}>🛎️</Text>
                            <Text style={styles.emptyTitle}>Chưa có dịch vụ nào</Text>
                            <Text style={styles.emptySub}>Liên hệ chủ nhà để biết thêm</Text>
                        </View>
                    }
                    ListHeaderComponent={
                        <View style={styles.infoBox}>
                            <Text style={styles.infoText}>
                                💡 Nhấn vào dịch vụ để gửi yêu cầu đăng ký. Chủ nhà sẽ xem xét và phản hồi.
                            </Text>
                        </View>
                    }
                    renderItem={({ item }) => {
                        const hasRequest = requests.some((r) => r.serviceId === item.serviceId && r.status === 'pending');
                        const isApproved = requests.some((r) => r.serviceId === item.serviceId && r.status === 'approved');
                        return (
                            <TouchableOpacity
                                style={[styles.serviceCard, isApproved && styles.serviceCardApproved]}
                                onPress={() => openRequest(item)}
                                activeOpacity={0.85}
                            >
                                <Text style={styles.serviceIcon}>{item.icon}</Text>
                                <View style={{ flex: 1 }}>
                                    <View style={styles.serviceRow}>
                                        <Text style={styles.serviceName}>{item.name}</Text>
                                        {isApproved ? (
                                            <View style={[styles.statusBadge, { backgroundColor: '#F0FDF4' }]}>
                                                <Text style={[styles.statusBadgeText, { color: '#16A34A' }]}>✓ Đang dùng</Text>
                                            </View>
                                        ) : hasRequest ? (
                                            <View style={[styles.statusBadge, { backgroundColor: '#FFFBEB' }]}>
                                                <Text style={[styles.statusBadgeText, { color: '#D97706' }]}>Chờ duyệt</Text>
                                            </View>
                                        ) : (
                                            <View style={[styles.statusBadge, { backgroundColor: '#EFF6FF' }]}>
                                                <Text style={[styles.statusBadgeText, { color: APP_COLORS.primary }]}>
                                                    {TYPE_LABEL[item.type] ?? item.type}
                                                </Text>
                                            </View>
                                        )}
                                    </View>
                                    <Text style={styles.servicePrice}>
                                        {amtFmt(item.unitPrice)} / {item.unit}
                                    </Text>
                                    {item.description ? (
                                        <Text style={styles.serviceDesc} numberOfLines={2}>{item.description}</Text>
                                    ) : null}
                                </View>
                                {!isApproved && !hasRequest && (
                                    <Text style={styles.requestHint}>Yêu cầu →</Text>
                                )}
                            </TouchableOpacity>
                        );
                    }}
                />
            ) : (
                // ── Danh sách yêu cầu của tenant ───────────
                <FlatList
                    data={requests}
                    keyExtractor={(r) => r.requestId}
                    contentContainerStyle={styles.list}
                    ListEmptyComponent={
                        <View style={styles.empty}>
                            <Text style={{ fontSize: 40 }}>📋</Text>
                            <Text style={styles.emptyTitle}>Chưa có yêu cầu nào</Text>
                            <Text style={styles.emptySub}>Chuyển sang tab Dịch vụ để đăng ký</Text>
                        </View>
                    }
                    renderItem={({ item }) => {
                        const cfg = STATUS_CFG[item.status] ?? STATUS_CFG.pending;
                        return (
                            <View style={styles.requestCard}>
                                <View style={styles.requestHeader}>
                                    <Text style={styles.requestIcon}>{item.serviceIcon}</Text>
                                    <View style={{ flex: 1 }}>
                                        <Text style={styles.requestName}>{item.serviceName}</Text>
                                        <Text style={styles.requestDate}>
                                            {item.createdAt?.toDate
                                                ? item.createdAt.toDate().toLocaleDateString('vi-VN')
                                                : '---'}
                                        </Text>
                                    </View>
                                    <View style={[styles.statusBadge, { backgroundColor: cfg.bg }]}>
                                        <Text style={[styles.statusBadgeText, { color: cfg.color }]}>{cfg.label}</Text>
                                    </View>
                                </View>
                                {item.note ? (
                                    <Text style={styles.requestNote}>📝 {item.note}</Text>
                                ) : null}
                            </View>
                        );
                    }}
                />
            )}

            {/* Modal gửi yêu cầu */}
            <Modal visible={showModal} animationType="slide" transparent onRequestClose={() => setShowModal(false)}>
                <View style={styles.modalOverlay}>
                    <View style={styles.modalBox}>
                        <View style={styles.modalHeader}>
                            <Text style={styles.modalTitle}>Yêu cầu dịch vụ</Text>
                            <TouchableOpacity onPress={() => setShowModal(false)}>
                                <Text style={styles.modalClose}>✕</Text>
                            </TouchableOpacity>
                        </View>

                        {selected && (
                            <>
                                <View style={styles.modalServiceInfo}>
                                    <Text style={{ fontSize: 36 }}>{selected.icon}</Text>
                                    <View style={{ flex: 1 }}>
                                        <Text style={styles.modalServiceName}>{selected.name}</Text>
                                        <Text style={styles.modalServicePrice}>
                                            {amtFmt(selected.unitPrice)} / {selected.unit}
                                        </Text>
                                        {selected.description ? (
                                            <Text style={styles.modalServiceDesc}>{selected.description}</Text>
                                        ) : null}
                                    </View>
                                </View>

                                <Text style={styles.modalNoteLabel}>Ghi chú thêm (tùy chọn)</Text>
                                <TextInput
                                    style={styles.modalNoteInput}
                                    value={note}
                                    onChangeText={setNote}
                                    placeholder="VD: Đăng ký 1 xe máy, bắt đầu từ tháng 5..."
                                    placeholderTextColor={APP_COLORS.textMuted}
                                    multiline
                                    numberOfLines={3}
                                    textAlignVertical="top"
                                />

                                <TouchableOpacity
                                    style={[styles.sendBtn, isSending && { opacity: 0.6 }]}
                                    onPress={handleSendRequest}
                                    disabled={isSending}
                                >
                                    {isSending
                                        ? <ActivityIndicator color="#fff" />
                                        : <Text style={styles.sendBtnText}>📤 Gửi yêu cầu</Text>
                                    }
                                </TouchableOpacity>
                                <Text style={styles.sendNote}>Chủ nhà sẽ xem xét và phản hồi trong thời gian sớm nhất</Text>
                            </>
                        )}
                    </View>
                </View>
            </Modal>
        </View>
    );
}

const styles = StyleSheet.create({
    header: {
        flexDirection: 'row', alignItems: 'center',
        backgroundColor: '#FFFFFF', paddingHorizontal: 16,
        paddingTop: 56, paddingBottom: 14,
        borderBottomWidth: 1, borderBottomColor: '#E5E7EB',
    },
    backBtn: { width: 36 },
    backBtnText: { fontSize: 22, color: APP_COLORS.primary },
    headerTitle: { flex: 1, fontSize: 17, fontFamily: FONTS.bold, color: APP_COLORS.text, textAlign: 'center' },

    tabs: { flexDirection: 'row', backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderBottomColor: '#E5E7EB' },
    tab: { flex: 1, paddingVertical: 12, alignItems: 'center' },
    tabActive: { borderBottomWidth: 2, borderBottomColor: APP_COLORS.primary },
    tabText: { fontSize: 14, color: APP_COLORS.textMuted, fontFamily: FONTS.medium },
    tabTextActive: { color: APP_COLORS.primary, fontFamily: FONTS.bold },
    badge: { color: '#D97706' },

    loadCenter: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    list: { padding: 16, paddingBottom: 40 },
    empty: { alignItems: 'center', paddingTop: 60, gap: 10 },
    emptyTitle: { fontSize: 16, fontFamily: FONTS.semiBold, color: APP_COLORS.text },
    emptySub: { fontSize: 13, color: APP_COLORS.textMuted },

    infoBox: { backgroundColor: '#EFF6FF', borderRadius: 10, padding: 12, marginBottom: 12, borderWidth: 1, borderColor: '#BFDBFE' },
    infoText: { fontSize: 13, color: '#1E40AF', lineHeight: 18 },

    serviceCard: {
        backgroundColor: '#FFFFFF', borderRadius: 14, padding: 14,
        marginBottom: 10, flexDirection: 'row', alignItems: 'center',
        gap: 12, elevation: 2,
    },
    serviceCardApproved: { borderWidth: 1.5, borderColor: '#BBF7D0' },
    serviceIcon: { fontSize: 32, width: 44, textAlign: 'center' },
    serviceRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
    serviceName: { fontSize: 15, fontFamily: FONTS.bold, color: APP_COLORS.text, flex: 1 },
    servicePrice: { fontSize: 13, color: APP_COLORS.primary, fontFamily: FONTS.semiBold, marginBottom: 2 },
    serviceDesc: { fontSize: 12, color: APP_COLORS.textMuted },
    statusBadge: { borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
    statusBadgeText: { fontSize: 11, fontFamily: FONTS.bold },
    requestHint: { fontSize: 12, color: APP_COLORS.primary, fontFamily: FONTS.semiBold },

    requestCard: { backgroundColor: '#FFFFFF', borderRadius: 14, padding: 14, marginBottom: 10, elevation: 2 },
    requestHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 6 },
    requestIcon: { fontSize: 28 },
    requestName: { fontSize: 15, fontFamily: FONTS.bold, color: APP_COLORS.text },
    requestDate: { fontSize: 12, color: APP_COLORS.textMuted, marginTop: 2 },
    requestNote: { fontSize: 13, color: APP_COLORS.textMuted, fontStyle: 'italic', backgroundColor: '#F9FAFB', borderRadius: 8, padding: 8 },

    modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
    modalBox: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, paddingBottom: 40 },
    modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
    modalTitle: { fontSize: 18, fontFamily: FONTS.bold, color: APP_COLORS.text },
    modalClose: { fontSize: 20, color: APP_COLORS.textMuted },

    modalServiceInfo: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', backgroundColor: '#F9FAFB', borderRadius: 12, padding: 14, marginBottom: 16 },
    modalServiceName: { fontSize: 16, fontFamily: FONTS.bold, color: APP_COLORS.text },
    modalServicePrice: { fontSize: 14, color: APP_COLORS.primary, fontFamily: FONTS.semiBold, marginTop: 2 },
    modalServiceDesc: { fontSize: 12, color: APP_COLORS.textMuted, marginTop: 4 },

    modalNoteLabel: { fontSize: 13, fontFamily: FONTS.semiBold, color: APP_COLORS.text, marginBottom: 8 },
    modalNoteInput: {
        borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 10,
        padding: 12, fontSize: 14, color: APP_COLORS.text,
        minHeight: 80, backgroundColor: '#FAFAFA', marginBottom: 16,
    },
    sendBtn: { backgroundColor: APP_COLORS.primary, borderRadius: 12, paddingVertical: 15, alignItems: 'center', marginBottom: 10 },
    sendBtnText: { color: '#FFFFFF', fontSize: 15, fontFamily: FONTS.bold },
    sendNote: { fontSize: 12, color: APP_COLORS.textMuted, textAlign: 'center' },
});
