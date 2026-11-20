// src/screens/admin/contracts/ContractListScreen.tsx

import React, { useEffect, useState } from 'react';
import {
    View, Text, FlatList, TouchableOpacity, StyleSheet,
    ActivityIndicator, TextInput, RefreshControl, Modal, Alert, Image, ScrollView,
} from 'react-native';
import {
    collection, query, where, onSnapshot, getDocs, doc, getDoc,
} from 'firebase/firestore';
import { format, differenceInDays } from 'date-fns';

import { db } from '../../../config/firebase';
import { COLLECTIONS, APP_COLORS, FONTS } from '../../../config/constants';
import { Contract, Room } from '../../../types';
import { terminateContract } from '../../../services/contract.service';

const BUILDING_ID = 'building_default';

const STATUS_CFG: Record<string, { label: string; color: string; bg: string }> = {
    active: { label: 'Đang hiệu lực', color: '#16A34A', bg: '#F0FDF4' },
    expired: { label: 'Hết hạn', color: '#DC2626', bg: '#FEF2F2' },
    pending: { label: 'Chờ ký', color: '#D97706', bg: '#FFFBEB' },
    terminated: { label: 'Đã chấm dứt', color: '#6B7280', bg: '#F3F4F6' },
};

const FILTER_TABS = [
    { key: 'all', label: 'Tất cả' },
    { key: 'active', label: 'Hiệu lực' },
    { key: 'expired', label: 'Hết hạn' },
    { key: 'terminated', label: 'Chấm dứt' },
];

async function resolveRoomNumber(roomId: string): Promise<string> {
    try {
        const snap = await getDoc(doc(db, COLLECTIONS.ROOMS, roomId));
        return snap.exists() ? (snap.data().roomNumber ?? roomId.slice(0, 6)) : roomId.slice(0, 6);
    } catch { return roomId.slice(0, 6); }
}


// ── Component chi tiết hợp đồng (tách riêng để tránh lỗi render) ──────────
function ContractDetail({
    item, getRoomNum, onTerminate,
}: {
    item: Contract;
    getRoomNum: (c: Contract) => string;
    onTerminate: () => void;
}) {
    const cfg = STATUS_CFG[item.status] ?? STATUS_CFG.pending;
    const endDate = item.endDate
        ? (item.endDate as any).toDate?.() ?? new Date(item.endDate as any)
        : null;
    const startDate = item.startDate
        ? (item.startDate as any).toDate?.() ?? new Date(item.startDate as any)
        : null;

    const rows: [string, string][] = [
        ['Mã HĐ', item.contractCode ?? '---'],
        ['Phòng', `Phòng ${getRoomNum(item)}`],
        ['Người thuê', item.tenantName ?? '---'],
        ['Số CCCD', (item as any).cccdNumber ?? '---'],
        ['Giá thuê', `${(item.monthlyRent ?? 0).toLocaleString('vi-VN')}₫/tháng`],
        ['Đặt cọc', `${(item.depositAmount ?? 0).toLocaleString('vi-VN')}₫`],
        ['Ngày đóng TT', `Mùng ${item.paymentDueDay ?? '---'} hàng tháng`],
        ['Giá điện', `${(item.electricPrice ?? 0).toLocaleString('vi-VN')}₫/kWh`],
        ['Giá nước', `${(item.waterPrice ?? 0).toLocaleString('vi-VN')}₫/m³`],
        ['Bắt đầu', startDate ? format(startDate, 'dd/MM/yyyy') : '---'],
        ['Kết thúc', endDate ? format(endDate, 'dd/MM/yyyy') : '---'],
    ];

    return (
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ padding: 20 }}>
            {/* Trạng thái */}
            <View style={[dtStyles.statusBadge, { backgroundColor: cfg.bg }]}>
                <Text style={[dtStyles.statusTxt, { color: cfg.color }]}>{cfg.label}</Text>
            </View>

            {/* Thông tin cơ bản */}
            {rows.map(([label, value]) => (
                <View key={label} style={dtStyles.row}>
                    <Text style={dtStyles.label}>{label}</Text>
                    <Text style={dtStyles.value}>{value}</Text>
                </View>
            ))}

            {/* Ảnh CCCD */}
            <View style={dtStyles.cccdSection}>
                <Text style={dtStyles.sectionTitle}>🪪 Ảnh CCCD</Text>
                <View style={dtStyles.cccdRow}>
                    <View style={{ flex: 1 }}>
                        <Text style={dtStyles.cccdLabel}>Mặt trước</Text>
                        {item.cccdFrontUrl ? (
                            <Image
                                source={{ uri: item.cccdFrontUrl }}
                                style={dtStyles.cccdImg}
                                resizeMode="cover"
                            />
                        ) : (
                            <View style={dtStyles.cccdEmpty}>
                                <Text style={dtStyles.cccdEmptyTxt}>Chưa có ảnh</Text>
                            </View>
                        )}
                    </View>
                    <View style={{ flex: 1 }}>
                        <Text style={dtStyles.cccdLabel}>Mặt sau</Text>
                        {item.cccdBackUrl ? (
                            <Image
                                source={{ uri: item.cccdBackUrl }}
                                style={dtStyles.cccdImg}
                                resizeMode="cover"
                            />
                        ) : (
                            <View style={dtStyles.cccdEmpty}>
                                <Text style={dtStyles.cccdEmptyTxt}>Chưa có ảnh</Text>
                            </View>
                        )}
                    </View>
                </View>
            </View>

            {/* Điều khoản */}
            {item.terms ? (
                <View style={dtStyles.termsBox}>
                    <Text style={dtStyles.sectionTitle}>📜 Điều khoản</Text>
                    <Text style={dtStyles.termsTxt}>{item.terms}</Text>
                </View>
            ) : null}

            {/* Lý do hủy (nếu đã hủy) */}
            {item.status === 'terminated' && item.terminationReason ? (
                <View style={dtStyles.terminatedBox}>
                    <Text style={dtStyles.sectionTitle}>Lý do chấm dứt:</Text>
                    <Text style={dtStyles.terminatedTxt}>{item.terminationReason}</Text>
                </View>
            ) : null}

            {/* Nút hủy HĐ */}
            {item.status === 'active' && (
                <TouchableOpacity style={dtStyles.terminateBtn} onPress={onTerminate}>
                    <Text style={dtStyles.terminateTxt}>🚫 Hủy hợp đồng này</Text>
                </TouchableOpacity>
            )}

            <View style={{ height: 20 }} />
        </ScrollView>
    );
}

const dtStyles = StyleSheet.create({
    statusBadge: { borderRadius: 8, paddingHorizontal: 12, paddingVertical: 6, alignSelf: 'flex-start', marginBottom: 14 },
    statusTxt: { fontSize: 13, fontFamily: FONTS.bold },
    row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 9, borderBottomWidth: 0.5, borderBottomColor: '#F3F4F6' },
    label: { fontSize: 13, color: APP_COLORS.textMuted },
    value: { fontSize: 13, fontFamily: FONTS.semiBold, color: APP_COLORS.text, textAlign: 'right', flex: 1, marginLeft: 12 },
    sectionTitle: { fontSize: 13, fontFamily: FONTS.bold, color: APP_COLORS.text, marginBottom: 10 },
    cccdSection: { marginTop: 16, marginBottom: 4 },
    cccdRow: { flexDirection: 'row', gap: 10 },
    cccdLabel: { fontSize: 11, color: APP_COLORS.textMuted, textAlign: 'center', marginBottom: 4 },
    cccdImg: { width: '100%', height: 100, borderRadius: 8 },
    cccdEmpty: { width: '100%', height: 100, borderRadius: 8, backgroundColor: '#F3F4F6', justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: '#E5E7EB', borderStyle: 'dashed' },
    cccdEmptyTxt: { fontSize: 12, color: APP_COLORS.textMuted },
    termsBox: { marginTop: 16, backgroundColor: '#F9FAFB', borderRadius: 10, padding: 12 },
    termsTxt: { fontSize: 12, color: APP_COLORS.text, lineHeight: 20 },
    terminatedBox: { marginTop: 12, backgroundColor: '#FEF2F2', borderRadius: 10, padding: 12, borderWidth: 1, borderColor: '#FECACA' },
    terminatedTxt: { fontSize: 13, color: '#991B1B' },
    terminateBtn: { marginTop: 16, backgroundColor: '#FEF2F2', borderRadius: 10, padding: 14, alignItems: 'center', borderWidth: 1, borderColor: '#FECACA' },
    terminateTxt: { color: '#DC2626', fontFamily: FONTS.bold, fontSize: 15 },
});

export default function ContractListScreen({ navigation }: any) {
    const [contracts, setContracts] = useState<Contract[]>([]);
    const [roomNames, setRoomNames] = useState<Record<string, string>>({});
    const [isLoading, setIsLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [activeTab, setActiveTab] = useState('all');
    const [search, setSearch] = useState('');

    // Modal chọn phòng
    const [showPicker, setShowPicker] = useState(false);
    const [pickerRooms, setPickerRooms] = useState<Room[]>([]);
    const [loadingRooms, setLoadingRooms] = useState(false);

    // Modal hủy hợp đồng
    const [showTerminate, setShowTerminate] = useState(false);
    const [selectedContract, setSelectedContract] = useState<Contract | null>(null);
    const [terminateReason, setTerminateReason] = useState('');
    const [isTerminating, setIsTerminating] = useState(false);

    // Modal chi tiết hợp đồng
    const [showDetail, setShowDetail] = useState(false);
    const [detailItem, setDetailItem] = useState<Contract | null>(null);

    // ── Load hợp đồng ────────────────────────────────────
    useEffect(() => {
        const q = query(
            collection(db, COLLECTIONS.CONTRACTS),
            where('buildingId', '==', BUILDING_ID)
        );
        const unsub = onSnapshot(q, async (snap) => {
            const data = snap.docs
                .map(d => ({ contractId: d.id, ...d.data() } as Contract))
                .sort((a, b) =>
                    ((b as any).createdAt?.toMillis?.() ?? 0) -
                    ((a as any).createdAt?.toMillis?.() ?? 0)
                );
            setContracts(data);

            // Resolve roomNumber cho HĐ chưa có
            const missing = data.filter(c => !c.roomNumber && c.roomId);
            if (missing.length > 0) {
                const resolved: Record<string, string> = {};
                await Promise.all(missing.map(async c => {
                    resolved[c.roomId] = await resolveRoomNumber(c.roomId);
                }));
                setRoomNames(prev => ({ ...prev, ...resolved }));
            }
            setIsLoading(false);
            setRefreshing(false);
        }, err => {
            console.error('ContractList:', err.message);
            setIsLoading(false);
            setRefreshing(false);
        });
        return () => unsub();
    }, []);

    // ── Mở picker phòng trống ────────────────────────────
    const openRoomPicker = async () => {
        setLoadingRooms(true);
        setShowPicker(true);
        try {
            const snap = await getDocs(query(
                collection(db, COLLECTIONS.ROOMS),
                where('buildingId', '==', BUILDING_ID),
                where('status', '==', 'available')
            ));
            setPickerRooms(snap.docs.map(d => ({ roomId: d.id, ...d.data() } as Room)));
        } catch (err) {
            console.error('Load rooms:', err);
        } finally {
            setLoadingRooms(false);
        }
    };

    const selectRoom = (room: Room) => {
        setShowPicker(false);
        navigation.navigate('ContractForm', { roomId: room.roomId, buildingId: BUILDING_ID });
    };

    // ── Xác nhận hủy HĐ ─────────────────────────────────
    const openTerminate = (item: Contract) => {
        setSelectedContract(item);
        setTerminateReason('');
        setShowTerminate(true);
    };

    const confirmTerminate = async () => {
        if (!selectedContract) return;
        if (!terminateReason.trim()) {
            Alert.alert('Vui lòng nhập lý do hủy hợp đồng');
            return;
        }
        setIsTerminating(true);
        try {
            await terminateContract(
                selectedContract.contractId,
                selectedContract.roomId,
                terminateReason.trim()
            );
            setShowTerminate(false);
            setShowDetail(false);
            Alert.alert('✅ Đã chấm dứt hợp đồng', `Phòng ${getRoomNum(selectedContract)} đã về trạng thái trống.`);
        } catch (e: any) {
            Alert.alert('❌ Lỗi', e.message);
        } finally {
            setIsTerminating(false);
        }
    };

    const getRoomNum = (item: Contract): string =>
        item.roomNumber || roomNames[item.roomId] || item.roomId?.slice(0, 6) || '---';

    const filtered = contracts.filter(c => {
        const matchTab = activeTab === 'all' || c.status === activeTab;
        const q = search.toLowerCase();
        const matchSearch = !q
            || c.contractCode?.toLowerCase().includes(q)
            || (c.tenantName ?? '').toLowerCase().includes(q)
            || getRoomNum(c).toLowerCase().includes(q);
        return matchTab && matchSearch;
    });

    const stats = {
        active: contracts.filter(c => c.status === 'active').length,
        expired: contracts.filter(c => c.status === 'expired').length,
        terminated: contracts.filter(c => c.status === 'terminated').length,
    };

    // ── Render card hợp đồng ─────────────────────────────
    const renderItem = ({ item }: { item: Contract }) => {
        const cfg = STATUS_CFG[item.status] ?? STATUS_CFG.pending;
        const endDate = item.endDate
            ? (item.endDate as any).toDate?.() ?? new Date(item.endDate as any)
            : null;
        const daysLeft = endDate ? differenceInDays(endDate, new Date()) : null;
        const expiringSoon = daysLeft !== null && daysLeft > 0 && daysLeft <= 30;

        return (
            <TouchableOpacity
                style={styles.card}
                activeOpacity={0.85}
                onPress={() => navigation.navigate('ContractDetail', { contractId: item.contractId })}
            >
                <View style={styles.cardHeader}>
                    <View style={{ flex: 1 }}>
                        <Text style={styles.contractCode}>{item.contractCode}</Text>
                        <Text style={styles.contractSub}>🚪 Phòng {getRoomNum(item)}</Text>
                    </View>
                    <View style={{ alignItems: 'flex-end', gap: 6 }}>
                        <View style={[styles.statusPill, { backgroundColor: cfg.bg }]}>
                            <Text style={[styles.statusText, { color: cfg.color }]}>{cfg.label}</Text>
                        </View>
                        {item.status === 'active' && (
                            <TouchableOpacity
                                style={styles.terminateBtn}
                                onPress={(e) => { e.stopPropagation?.(); openTerminate(item); }}
                            >
                                <Text style={styles.terminateBtnTxt}>🚫 Hủy HĐ</Text>
                            </TouchableOpacity>
                        )}
                    </View>
                </View>

                <View style={styles.infoRow}>
                    <View style={styles.infoItem}>
                        <Text style={styles.infoLabel}>Người thuê</Text>
                        <Text style={styles.infoValue} numberOfLines={1}>{item.tenantName ?? '---'}</Text>
                    </View>
                    <View style={styles.infoItem}>
                        <Text style={styles.infoLabel}>Giá thuê</Text>
                        <Text style={styles.infoValue}>{(item.monthlyRent ?? 0).toLocaleString('vi-VN')}₫</Text>
                    </View>
                    <View style={styles.infoItem}>
                        <Text style={styles.infoLabel}>Hết hạn</Text>
                        <Text style={[styles.infoValue, expiringSoon && { color: '#D97706' }]}>
                            {endDate ? format(endDate, 'dd/MM/yy') : '---'}
                        </Text>
                    </View>
                </View>

                {expiringSoon && (
                    <View style={styles.warnBanner}>
                        <Text style={styles.warnText}>⚠️ Còn {daysLeft} ngày hết hạn</Text>
                    </View>
                )}
            </TouchableOpacity>
        );
    };

    if (isLoading) {
        return (
            <View style={styles.centered}>
                <ActivityIndicator size="large" color={APP_COLORS.primary} />
                <Text style={{ marginTop: 10, color: APP_COLORS.textMuted }}>Đang tải hợp đồng...</Text>
            </View>
        );
    }

    return (
        <View style={styles.container}>

            {/* Header */}
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={{ width: 36 }}>
                    <Text style={{ fontSize: 22, color: '#fff' }}>←</Text>
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Hợp đồng</Text>
                <TouchableOpacity style={styles.addBtn} onPress={openRoomPicker}>
                    <Text style={styles.addBtnText}>+ Thêm</Text>
                </TouchableOpacity>
            </View>

            {/* Stats */}
            <View style={styles.statsRow}>
                {[
                    { num: stats.active, label: 'Hiệu lực', color: '#16A34A' },
                    { num: stats.expired, label: 'Hết hạn', color: '#DC2626' },
                    { num: stats.terminated, label: 'Chấm dứt', color: '#6B7280' },
                    { num: contracts.length, label: 'Tổng', color: APP_COLORS.primary },
                ].map(s => (
                    <View key={s.label} style={styles.statItem}>
                        <Text style={[styles.statNum, { color: s.color }]}>{s.num}</Text>
                        <Text style={styles.statLabel}>{s.label}</Text>
                    </View>
                ))}
            </View>

            {/* Search */}
            <View style={styles.searchBar}>
                <Text style={{ fontSize: 16 }}>🔍</Text>
                <TextInput
                    style={styles.searchInput}
                    placeholder="Tìm mã HĐ, tên, số phòng..."
                    value={search}
                    onChangeText={setSearch}
                    placeholderTextColor={APP_COLORS.textMuted}
                />
                {search.length > 0 && (
                    <TouchableOpacity onPress={() => setSearch('')}>
                        <Text style={{ color: APP_COLORS.textMuted }}>✕</Text>
                    </TouchableOpacity>
                )}
            </View>

            {/* Tabs */}
            <View style={styles.tabs}>
                {FILTER_TABS.map(tab => {
                    const cnt = tab.key === 'all' ? contracts.length : contracts.filter(c => c.status === tab.key).length;
                    const active = activeTab === tab.key;
                    return (
                        <TouchableOpacity key={tab.key}
                            style={[styles.tab, active && styles.tabActive]}
                            onPress={() => setActiveTab(tab.key)}
                        >
                            <Text style={[styles.tabText, active && styles.tabTextActive]}>
                                {tab.label}{cnt > 0 ? ` (${cnt})` : ''}
                            </Text>
                        </TouchableOpacity>
                    );
                })}
            </View>

            <FlatList
                data={filtered}
                keyExtractor={item => item.contractId}
                renderItem={renderItem}
                contentContainerStyle={styles.list}
                showsVerticalScrollIndicator={false}
                refreshControl={
                    <RefreshControl refreshing={refreshing} onRefresh={() => setRefreshing(true)} tintColor={APP_COLORS.primary} />
                }
                ListEmptyComponent={
                    <View style={styles.emptyBox}>
                        <Text style={{ fontSize: 48 }}>📋</Text>
                        <Text style={styles.emptyText}>{search ? 'Không tìm thấy' : 'Chưa có hợp đồng nào'}</Text>
                        <Text style={styles.emptySub}>Nhấn "+ Thêm" để tạo hợp đồng mới</Text>
                    </View>
                }
            />

            {/* Modal chi tiết → đã chuyển sang ContractDetailScreen */}

            {/* ══ MODAL HỦY HỢP ĐỒNG ══════════════════════ */}
            <Modal visible={showTerminate} animationType="fade" transparent onRequestClose={() => setShowTerminate(false)}>
                <View style={styles.modalOverlay}>
                    <View style={[styles.modalBox, { marginHorizontal: 20 }]}>
                        <View style={styles.modalHeader}>
                            <Text style={styles.modalTitle}>🚫 Hủy hợp đồng</Text>
                            <TouchableOpacity onPress={() => setShowTerminate(false)} disabled={isTerminating}>
                                <Text style={styles.modalClose}>✕</Text>
                            </TouchableOpacity>
                        </View>
                        <View style={{ padding: 20 }}>
                            {selectedContract && (
                                <Text style={styles.terminateInfo}>
                                    Hợp đồng: <Text style={{ fontFamily: FONTS.bold }}>{selectedContract.contractCode}</Text>{'\n'}
                                    Phòng: <Text style={{ fontFamily: FONTS.bold }}>Phòng {getRoomNum(selectedContract)}</Text>{'\n'}
                                    Người thuê: <Text style={{ fontFamily: FONTS.bold }}>{selectedContract.tenantName ?? '---'}</Text>
                                </Text>
                            )}
                            <Text style={styles.terminateWarning}>
                                ⚠️ Sau khi hủy, phòng sẽ trở về trạng thái "Còn trống". Thao tác này không thể hoàn tác.
                            </Text>
                            <Text style={styles.label}>Lý do hủy hợp đồng *</Text>
                            <TextInput
                                style={styles.terminateInput}
                                placeholder="Nhập lý do hủy hợp đồng..."
                                placeholderTextColor={APP_COLORS.textMuted}
                                value={terminateReason}
                                onChangeText={setTerminateReason}
                                multiline
                                numberOfLines={3}
                                textAlignVertical="top"
                                editable={!isTerminating}
                            />
                            <View style={styles.terminateBtnRow}>
                                <TouchableOpacity
                                    style={styles.cancelBtn}
                                    onPress={() => setShowTerminate(false)}
                                    disabled={isTerminating}
                                >
                                    <Text style={styles.cancelBtnTxt}>Không</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={[styles.confirmBtn, isTerminating && { opacity: 0.6 }]}
                                    onPress={confirmTerminate}
                                    disabled={isTerminating}
                                >
                                    {isTerminating
                                        ? <ActivityIndicator size="small" color="#fff" />
                                        : <Text style={styles.confirmBtnTxt}>Xác nhận hủy</Text>
                                    }
                                </TouchableOpacity>
                            </View>
                        </View>
                    </View>
                </View>
            </Modal>

            {/* ══ MODAL CHỌN PHÒNG ═════════════════════════ */}
            <Modal visible={showPicker} animationType="slide" transparent onRequestClose={() => setShowPicker(false)}>
                <View style={styles.modalOverlay}>
                    <View style={styles.modalBox}>
                        <View style={styles.modalHeader}>
                            <Text style={styles.modalTitle}>🚪 Chọn phòng để tạo HĐ</Text>
                            <TouchableOpacity onPress={() => setShowPicker(false)}>
                                <Text style={styles.modalClose}>✕</Text>
                            </TouchableOpacity>
                        </View>
                        {loadingRooms ? (
                            <View style={styles.modalLoading}>
                                <ActivityIndicator color={APP_COLORS.primary} />
                                <Text style={{ color: APP_COLORS.textMuted, marginTop: 8 }}>Đang tải...</Text>
                            </View>
                        ) : pickerRooms.length === 0 ? (
                            <View style={styles.modalLoading}>
                                <Text style={{ fontSize: 36 }}>🚪</Text>
                                <Text style={styles.emptyText}>Không có phòng trống nào</Text>
                            </View>
                        ) : (
                            <FlatList
                                data={pickerRooms}
                                keyExtractor={r => r.roomId}
                                style={{ maxHeight: 400 }}
                                renderItem={({ item }) => (
                                    <TouchableOpacity style={styles.roomOption} onPress={() => selectRoom(item)}>
                                        <View style={{ flex: 1 }}>
                                            <Text style={styles.roomOptionNum}>Phòng {item.roomNumber}</Text>
                                            <Text style={styles.roomOptionSub}>
                                                Tầng {item.floor} · {item.area}m² · {item.monthlyRent.toLocaleString('vi-VN')}₫/tháng
                                            </Text>
                                        </View>
                                        <View style={styles.availableBadge}>
                                            <Text style={styles.availableBadgeText}>Còn trống →</Text>
                                        </View>
                                    </TouchableOpacity>
                                )}
                            />
                        )}
                    </View>
                </View>
            </Modal>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F9FAFB' },
    centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },

    header: { backgroundColor: APP_COLORS.primary, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 56, paddingBottom: 16, gap: 10 },
    headerTitle: { fontSize: 20, fontFamily: FONTS.bold, color: '#FFF', flex: 1 },
    addBtn: { backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: 8, paddingHorizontal: 14, paddingVertical: 7 },
    addBtnText: { color: '#FFF', fontFamily: FONTS.bold, fontSize: 14 },

    statsRow: { flexDirection: 'row', backgroundColor: '#FFF', paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: '#E5E7EB' },
    statItem: { flex: 1, alignItems: 'center' },
    statNum: { fontSize: 22, fontFamily: FONTS.bold },
    statLabel: { fontSize: 11, color: APP_COLORS.textMuted, marginTop: 2 },

    searchBar: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFF', marginHorizontal: 16, marginVertical: 10, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, borderWidth: 1, borderColor: '#E5E7EB', gap: 8 },
    searchInput: { flex: 1, fontSize: 14, color: APP_COLORS.text },

    tabs: { flexDirection: 'row', paddingHorizontal: 12, gap: 6, marginBottom: 8 },
    tab: { flex: 1, paddingVertical: 7, borderRadius: 8, alignItems: 'center', backgroundColor: '#F3F4F6' },
    tabActive: { backgroundColor: APP_COLORS.primary },
    tabText: { fontSize: 11, color: APP_COLORS.textMuted, fontFamily: FONTS.semiBold },
    tabTextActive: { color: '#FFF' },

    list: { padding: 16, gap: 12 },

    card: { backgroundColor: '#FFF', borderRadius: 14, padding: 14, elevation: 2 },
    cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 },
    contractCode: { fontSize: 15, fontFamily: FONTS.bold, color: APP_COLORS.text },
    contractSub: { fontSize: 12, color: APP_COLORS.textMuted, marginTop: 2 },
    statusPill: { borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 },
    statusText: { fontSize: 11, fontFamily: FONTS.bold },
    terminateBtn: { backgroundColor: '#FEF2F2', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4, borderWidth: 1, borderColor: '#FECACA' },
    terminateBtnTxt: { fontSize: 11, color: '#DC2626', fontFamily: FONTS.bold },

    infoRow: { flexDirection: 'row', backgroundColor: '#F9FAFB', borderRadius: 10, padding: 10 },
    infoItem: { flex: 1, alignItems: 'center' },
    infoLabel: { fontSize: 10, color: APP_COLORS.textMuted, marginBottom: 3 },
    infoValue: { fontSize: 12, fontFamily: FONTS.semiBold, color: APP_COLORS.text },

    warnBanner: { backgroundColor: '#FFFBEB', borderRadius: 8, padding: 8, marginTop: 10, borderWidth: 1, borderColor: '#FDE68A' },
    warnText: { fontSize: 12, color: '#92400E', fontFamily: FONTS.semiBold },

    emptyBox: { alignItems: 'center', paddingTop: 60, gap: 8 },
    emptyText: { fontSize: 15, color: APP_COLORS.textMuted, fontFamily: FONTS.semiBold },
    emptySub: { fontSize: 13, color: APP_COLORS.textMuted },

    // Modal chung
    modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
    modalBox: { backgroundColor: '#FFF', borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingBottom: 34, maxHeight: '90%' },
    modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20, borderBottomWidth: 1, borderBottomColor: '#E5E7EB' },
    modalTitle: { fontSize: 17, fontFamily: FONTS.bold, color: APP_COLORS.text },
    modalClose: { fontSize: 20, color: APP_COLORS.textMuted, padding: 4 },
    modalLoading: { alignItems: 'center', padding: 40, gap: 10 },

    // Chi tiết HĐ
    detailStatusBadge: { borderRadius: 8, paddingHorizontal: 12, paddingVertical: 6, alignSelf: 'flex-start', marginBottom: 14 },
    detailStatusTxt: { fontSize: 13, fontFamily: FONTS.bold },
    detailRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8, borderBottomWidth: 0.5, borderBottomColor: '#F3F4F6' },
    detailLabel: { fontSize: 13, color: APP_COLORS.textMuted },
    detailValue: { fontSize: 13, fontFamily: FONTS.semiBold, color: APP_COLORS.text, textAlign: 'right', flex: 1, marginLeft: 12 },
    terminateFullBtn: { backgroundColor: '#FEF2F2', borderRadius: 10, padding: 14, alignItems: 'center', marginTop: 16, borderWidth: 1, borderColor: '#FECACA' },
    terminateFullBtnTxt: { color: '#DC2626', fontFamily: FONTS.bold, fontSize: 15 },
    terminateReasonBox: { backgroundColor: '#F3F4F6', borderRadius: 8, padding: 12, marginTop: 12 },
    terminateReasonLabel: { fontSize: 12, color: APP_COLORS.textMuted, marginBottom: 4 },
    terminateReasonTxt: { fontSize: 13, color: APP_COLORS.text },

    // Modal hủy HĐ
    terminateInfo: { fontSize: 14, color: APP_COLORS.text, lineHeight: 22, marginBottom: 12 },
    terminateWarning: { backgroundColor: '#FEF2F2', borderRadius: 8, padding: 10, marginBottom: 14, fontSize: 12, color: '#991B1B', lineHeight: 18 },
    label: { fontSize: 13, fontFamily: FONTS.semiBold, color: APP_COLORS.text, marginBottom: 6 },
    terminateInput: { borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 9, padding: 12, fontSize: 14, color: APP_COLORS.text, height: 90, textAlignVertical: 'top', marginBottom: 16 },
    terminateBtnRow: { flexDirection: 'row', gap: 12 },
    cancelBtn: { flex: 1, borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 10, paddingVertical: 13, alignItems: 'center' },
    cancelBtnTxt: { fontSize: 15, color: APP_COLORS.textMuted, fontFamily: FONTS.semiBold },
    confirmBtn: { flex: 1, backgroundColor: '#DC2626', borderRadius: 10, paddingVertical: 13, alignItems: 'center' },
    confirmBtnTxt: { fontSize: 15, color: '#FFF', fontFamily: FONTS.bold },

    // CCCD
    cccdImg: { width: '100%', height: 90, borderRadius: 8, backgroundColor: '#F3F4F6' },

    // Chọn phòng
    roomOption: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, borderBottomWidth: 0.5, borderBottomColor: '#F3F4F6' },
    roomOptionNum: { fontSize: 15, fontFamily: FONTS.bold, color: APP_COLORS.text },
    roomOptionSub: { fontSize: 12, color: APP_COLORS.textMuted, marginTop: 2 },
    availableBadge: { backgroundColor: '#F0FDF4', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 },
    availableBadgeText: { fontSize: 12, color: '#16A34A', fontFamily: FONTS.semiBold },
});
