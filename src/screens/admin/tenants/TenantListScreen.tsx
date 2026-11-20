// src/screens/admin/tenants/TenantListScreen.tsx
// FIX: Đọc từ TENANTS collection (có status đúng) thay vì USERS

import React, { useEffect, useState } from 'react';
import {
    View, Text, FlatList, TouchableOpacity,
    StyleSheet, ActivityIndicator, TextInput,
    RefreshControl, Image,
} from 'react-native';
import {
    collection, query, where, onSnapshot, getDocs,
} from 'firebase/firestore';

import { db } from '../../../config/firebase';
import { COLLECTIONS, APP_COLORS, FONTS } from '../../../config/constants';

interface TenantRow {
    // Từ TENANTS collection
    tenantId: string;
    userId: string;
    roomId: string;
    fullName: string;
    status: 'active' | 'moved_out' | 'suspended';
    occupation?: string;
    phone?: string;
    moveInDate?: any;
    moveOutDate?: any;
    // Từ ROOMS (join)
    roomNumber?: string;
    // Từ USERS (join)
    email?: string;
    avatarUrl?: string;
}

const STATUS_CFG: Record<string, { label: string; color: string; bg: string }> = {
    active: { label: 'Đang thuê', color: '#16A34A', bg: '#F0FDF4' },
    moved_out: { label: 'Đã rời đi', color: '#6B7280', bg: '#F3F4F6' },
    suspended: { label: 'Tạm ngưng', color: '#DC2626', bg: '#FEF2F2' },
};

const FILTER_TABS = [
    { key: 'all', label: 'Tất cả' },
    { key: 'active', label: 'Đang thuê' },
    { key: 'moved_out', label: 'Đã rời' },
    { key: 'suspended', label: 'Tạm ngưng' },
];

const BUILDING_ID = 'building_default';

export default function TenantListScreen({ navigation }: any) {
    const [tenants, setTenants] = useState<TenantRow[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [activeTab, setActiveTab] = useState('all');
    const [search, setSearch] = useState('');

    // ── Load từ TENANTS + join ROOMS + USERS ─────────────
    const loadTenants = async () => {
        try {
            // 1. Lấy tất cả tenants của building
            const tSnap = await getDocs(query(
                collection(db, COLLECTIONS.TENANTS),
                where('buildingId', '==', BUILDING_ID)
            ));

            // 2. Lấy tất cả rooms để map roomNumber
            const rSnap = await getDocs(query(
                collection(db, COLLECTIONS.ROOMS),
                where('buildingId', '==', BUILDING_ID)
            ));
            const roomMap: Record<string, string> = {};
            rSnap.docs.forEach(d => {
                roomMap[d.id] = d.data().roomNumber ?? '';
            });

            // 3. Lấy users để map email + avatarUrl
            const uSnap = await getDocs(query(
                collection(db, COLLECTIONS.USERS),
                where('role', '==', 'tenant')
            ));
            const userMap: Record<string, { email: string; avatarUrl: string; phone: string }> = {};
            uSnap.docs.forEach(d => {
                userMap[d.id] = {
                    email: d.data().email ?? '',
                    avatarUrl: d.data().avatarUrl ?? '',
                    phone: d.data().phone ?? '',
                };
            });

            // 4. Gộp dữ liệu
            const rows: TenantRow[] = tSnap.docs.map(d => {
                const t = d.data();
                const u = userMap[t.userId] ?? {};
                return {
                    tenantId: d.id,
                    userId: t.userId ?? '',
                    roomId: t.roomId ?? '',
                    fullName: t.fullName ?? u.email ?? '---',
                    status: t.status ?? 'active',
                    occupation: t.occupation,
                    phone: t.phone || u.phone || '',
                    moveInDate: t.moveInDate,
                    moveOutDate: t.moveOutDate,
                    roomNumber: roomMap[t.roomId] ?? '',
                    email: u.email ?? '',
                    avatarUrl: u.avatarUrl ?? '',
                };
            });

            // Sắp xếp: active trước, rồi theo tên
            rows.sort((a, b) => {
                if (a.status === 'active' && b.status !== 'active') return -1;
                if (b.status === 'active' && a.status !== 'active') return 1;
                return (a.fullName ?? '').localeCompare(b.fullName ?? '', 'vi');
            });

            setTenants(rows);
        } catch (e) {
            console.error('loadTenants:', e);
        } finally {
            setIsLoading(false);
            setRefreshing(false);
        }
    };

    // ── Realtime listen TENANTS → reload khi có thay đổi ─
    useEffect(() => {
        setIsLoading(true);
        loadTenants();

        // Lắng nghe TENANTS realtime để tự cập nhật khi hủy HĐ
        const q = query(
            collection(db, COLLECTIONS.TENANTS),
            where('buildingId', '==', BUILDING_ID)
        );
        const unsub = onSnapshot(q, () => {
            loadTenants(); // reload đầy đủ kèm join
        }, err => {
            console.error('TenantList snapshot:', err.message);
        });

        return () => unsub();
    }, []);

    const onRefresh = () => {
        setRefreshing(true);
        loadTenants();
    };

    const filtered = tenants.filter(t => {
        const matchTab = activeTab === 'all' || t.status === activeTab;
        const q = search.toLowerCase();
        const matchSearch = !q
            || t.fullName?.toLowerCase().includes(q)
            || t.phone?.includes(q)
            || t.roomNumber?.toLowerCase().includes(q)
            || t.email?.toLowerCase().includes(q);
        return matchTab && matchSearch;
    });

    const stats = {
        active: tenants.filter(t => t.status === 'active').length,
        moved_out: tenants.filter(t => t.status === 'moved_out').length,
        suspended: tenants.filter(t => t.status === 'suspended').length,
    };

    const renderItem = ({ item }: { item: TenantRow }) => {
        const cfg = STATUS_CFG[item.status] ?? STATUS_CFG.moved_out;
        const initials = item.fullName
            ? item.fullName.split(' ').slice(-2).map(w => w[0]).join('').toUpperCase()
            : '?';

        return (
            <TouchableOpacity
                style={[styles.card, item.status !== 'active' && styles.cardInactive]}
                onPress={() => navigation.navigate('TenantDetail', { tenantId: item.userId })}
                activeOpacity={0.85}
            >
                <View style={styles.avatarWrap}>
                    {item.avatarUrl ? (
                        <Image source={{ uri: item.avatarUrl }} style={styles.avatar} />
                    ) : (
                        <View style={[styles.avatar, styles.avatarFallback,
                        item.status !== 'active' && { backgroundColor: '#9CA3AF' }
                        ]}>
                            <Text style={styles.avatarInitials}>{initials}</Text>
                        </View>
                    )}
                    {item.status === 'active' && <View style={styles.onlineDot} />}
                </View>

                <View style={styles.info}>
                    <View style={styles.infoTop}>
                        <Text style={styles.tenantName} numberOfLines={1}>{item.fullName}</Text>
                        <View style={[styles.statusPill, { backgroundColor: cfg.bg }]}>
                            <Text style={[styles.statusText, { color: cfg.color }]}>{cfg.label}</Text>
                        </View>
                    </View>
                    <Text style={styles.tenantPhone}>{item.phone || item.email || '---'}</Text>
                    {item.roomNumber ? (
                        <Text style={[styles.tenantRoom,
                        item.status !== 'active' && { color: APP_COLORS.textMuted }
                        ]}>
                            🚪 Phòng {item.roomNumber}
                            {item.status === 'moved_out' ? ' · Đã rời' : ''}
                        </Text>
                    ) : null}
                </View>
                <Text style={styles.arrow}>›</Text>
            </TouchableOpacity>
        );
    };

    if (isLoading) {
        return (
            <View style={styles.centered}>
                <ActivityIndicator size="large" color={APP_COLORS.primary} />
                <Text style={{ marginTop: 10, color: APP_COLORS.textMuted }}>Đang tải người thuê...</Text>
            </View>
        );
    }

    return (
        <View style={styles.container}>
            {/* Header */}
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
                    <Text style={styles.backBtnText}>←</Text>
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Người thuê</Text>
                <View style={styles.headerBadge}>
                    <Text style={styles.headerBadgeText}>{tenants.length} người</Text>
                </View>
            </View>

            {/* Stats */}
            <View style={styles.statsRow}>
                <View style={styles.statItem}>
                    <Text style={[styles.statNum, { color: '#16A34A' }]}>{stats.active}</Text>
                    <Text style={styles.statLabel}>Đang thuê</Text>
                </View>
                <View style={styles.statItem}>
                    <Text style={[styles.statNum, { color: '#6B7280' }]}>{stats.moved_out}</Text>
                    <Text style={styles.statLabel}>Đã rời</Text>
                </View>
                <View style={styles.statItem}>
                    <Text style={[styles.statNum, { color: '#DC2626' }]}>{stats.suspended}</Text>
                    <Text style={styles.statLabel}>Tạm ngưng</Text>
                </View>
                <View style={styles.statItem}>
                    <Text style={[styles.statNum, { color: APP_COLORS.primary }]}>{tenants.length}</Text>
                    <Text style={styles.statLabel}>Tổng</Text>
                </View>
            </View>

            {/* Search */}
            <View style={styles.searchBar}>
                <Text style={{ fontSize: 16 }}>🔍</Text>
                <TextInput
                    style={styles.searchInput}
                    placeholder="Tìm tên, SĐT, số phòng..."
                    value={search}
                    onChangeText={setSearch}
                    placeholderTextColor={APP_COLORS.textMuted}
                />
                {search.length > 0 && (
                    <TouchableOpacity onPress={() => setSearch('')}>
                        <Text style={{ fontSize: 16, color: APP_COLORS.textMuted }}>✕</Text>
                    </TouchableOpacity>
                )}
            </View>

            {/* Tabs */}
            <View style={styles.tabs}>
                {FILTER_TABS.map(tab => {
                    const count = tab.key === 'all'
                        ? tenants.length
                        : tenants.filter(t => t.status === tab.key).length;
                    const active = activeTab === tab.key;
                    return (
                        <TouchableOpacity key={tab.key}
                            style={[styles.tab, active && styles.tabActive]}
                            onPress={() => setActiveTab(tab.key)}
                        >
                            <Text style={[styles.tabText, active && styles.tabTextActive]}>
                                {tab.label}{count > 0 ? ` (${count})` : ''}
                            </Text>
                        </TouchableOpacity>
                    );
                })}
            </View>

            <FlatList
                data={filtered}
                keyExtractor={item => item.tenantId}
                renderItem={renderItem}
                contentContainerStyle={styles.list}
                showsVerticalScrollIndicator={false}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={onRefresh}
                        tintColor={APP_COLORS.primary}
                    />
                }
                ListEmptyComponent={
                    <View style={styles.emptyBox}>
                        <Text style={styles.emptyIcon}>👥</Text>
                        <Text style={styles.emptyText}>
                            {search ? 'Không tìm thấy kết quả' : 'Chưa có người thuê nào'}
                        </Text>
                        <Text style={styles.emptySub}>Tạo hợp đồng để thêm người thuê</Text>
                    </View>
                }
            />
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F9FAFB' },
    centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },

    header: { backgroundColor: APP_COLORS.primary, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 56, paddingBottom: 16, gap: 10 },
    backBtn: { width: 36 },
    backBtnText: { fontSize: 22, color: '#FFFFFF' },
    headerTitle: { fontSize: 22, fontFamily: FONTS.bold, color: '#FFF', flex: 1 },
    headerBadge: { backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 5 },
    headerBadgeText: { color: '#FFF', fontSize: 13, fontFamily: FONTS.semiBold },

    statsRow: { flexDirection: 'row', backgroundColor: '#FFF', paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: '#E5E7EB' },
    statItem: { flex: 1, alignItems: 'center' },
    statNum: { fontSize: 22, fontFamily: FONTS.bold },
    statLabel: { fontSize: 10, color: APP_COLORS.textMuted, marginTop: 2 },

    searchBar: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFF', marginHorizontal: 16, marginVertical: 10, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, borderWidth: 1, borderColor: '#E5E7EB', gap: 8 },
    searchInput: { flex: 1, fontSize: 14, color: APP_COLORS.text },

    tabs: { flexDirection: 'row', paddingHorizontal: 12, gap: 6, marginBottom: 8 },
    tab: { flex: 1, paddingVertical: 7, borderRadius: 8, alignItems: 'center', backgroundColor: '#F3F4F6' },
    tabActive: { backgroundColor: APP_COLORS.primary },
    tabText: { fontSize: 11, color: APP_COLORS.textMuted, fontFamily: FONTS.semiBold },
    tabTextActive: { color: '#FFF' },

    list: { padding: 16, gap: 10 },

    card: { backgroundColor: '#FFF', borderRadius: 14, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12, elevation: 2 },
    cardInactive: { opacity: 0.7, backgroundColor: '#F9FAFB' },

    avatarWrap: { position: 'relative' },
    avatar: { width: 52, height: 52, borderRadius: 26 },
    avatarFallback: { backgroundColor: APP_COLORS.primary, justifyContent: 'center', alignItems: 'center' },
    avatarInitials: { color: '#FFF', fontSize: 18, fontFamily: FONTS.bold },
    onlineDot: { position: 'absolute', bottom: 1, right: 1, width: 13, height: 13, borderRadius: 7, backgroundColor: '#22C55E', borderWidth: 2, borderColor: '#FFF' },

    info: { flex: 1 },
    infoTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 3 },
    tenantName: { fontSize: 15, fontFamily: FONTS.bold, color: APP_COLORS.text, flex: 1, marginRight: 6 },
    tenantPhone: { fontSize: 12, color: APP_COLORS.textMuted, marginBottom: 2 },
    tenantRoom: { fontSize: 12, color: APP_COLORS.primary, fontFamily: FONTS.semiBold },
    statusPill: { borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
    statusText: { fontSize: 10, fontFamily: FONTS.bold },
    arrow: { fontSize: 22, color: APP_COLORS.gray },

    emptyBox: { alignItems: 'center', paddingTop: 60, gap: 8 },
    emptyIcon: { fontSize: 48 },
    emptyText: { fontSize: 15, color: APP_COLORS.textMuted, fontFamily: FONTS.semiBold },
    emptySub: { fontSize: 13, color: APP_COLORS.textMuted },
});
