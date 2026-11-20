import React, { useEffect, useState } from 'react';
import {
    View, Text, FlatList, TouchableOpacity,
    StyleSheet, TextInput, ActivityIndicator,
} from 'react-native';
import { subscribeAllRooms } from '../../../services/room.service';
import { useAppDispatch, useAppSelector } from '../../../store';
import { setRooms, setFilter, setSearchQuery } from '../../../store/slices/roomSlice';
import { Room } from '../../../types';
import RoomCard from '../../../components/room/RoomCard';
import { APP_COLORS, FONTS } from '../../../config/constants';

const FILTERS = [
    { key: 'all', label: 'Tất cả' },
    { key: 'available', label: 'Còn trống' },
    { key: 'rented', label: 'Đang thuê' },
    { key: 'maintenance', label: 'Bảo trì' },
] as const;

export default function RoomListScreen({ navigation }: any) {
    const dispatch = useAppDispatch();
    const { rooms, filter, searchQuery, isLoading } = useAppSelector((s) => s.rooms);
    const [stats, setStats] = useState({ total: 0, available: 0, rented: 0 });

    useEffect(() => {
        dispatch({ type: 'rooms/setLoading', payload: true });
        const unsub = subscribeAllRooms((data) => {
            dispatch(setRooms(data));
            setStats({
                total: data.length,
                available: data.filter((r) => r.status === 'available').length,
                rented: data.filter((r) => r.status === 'rented').length,
            });
        });
        return () => unsub();
    }, []);

    const filtered: Room[] = rooms.filter((r) => {
        const matchFilter = filter === 'all' || r.status === filter;
        const matchSearch = !searchQuery || r.roomNumber.toLowerCase().includes(searchQuery.toLowerCase());
        return matchFilter && matchSearch;
    });

    const renderHeader = () => (
        <View>
            <View style={styles.statsRow}>
                <View style={styles.statBox}>
                    <Text style={styles.statNum}>{stats.total}</Text>
                    <Text style={styles.statLabel}>Tổng phòng</Text>
                </View>
                <View style={[styles.statBox, { backgroundColor: APP_COLORS.successLight }]}>
                    <Text style={[styles.statNum, { color: APP_COLORS.success }]}>{stats.available}</Text>
                    <Text style={styles.statLabel}>Còn trống</Text>
                </View>
                <View style={[styles.statBox, { backgroundColor: APP_COLORS.primaryLight }]}>
                    <Text style={[styles.statNum, { color: APP_COLORS.primary }]}>{stats.rented}</Text>
                    <Text style={styles.statLabel}>Đang thuê</Text>
                </View>
            </View>

            <View style={styles.searchBox}>
                <Text style={styles.searchIcon}>🔍</Text>
                <TextInput
                    style={styles.searchInput}
                    placeholder="Tìm số phòng..."
                    placeholderTextColor={APP_COLORS.textMuted}
                    value={searchQuery}
                    onChangeText={(t) => dispatch(setSearchQuery(t))}
                />
                {searchQuery.length > 0 && (
                    <TouchableOpacity onPress={() => dispatch(setSearchQuery(''))}>
                        <Text style={{ fontSize: 16, color: APP_COLORS.textMuted }}>✕</Text>
                    </TouchableOpacity>
                )}
            </View>

            <View style={styles.filterRow}>
                {FILTERS.map((f) => (
                    <TouchableOpacity
                        key={f.key}
                        style={[styles.filterBtn, filter === f.key && styles.filterBtnActive]}
                        onPress={() => dispatch(setFilter(f.key))}
                    >
                        <Text style={[styles.filterText, filter === f.key && styles.filterTextActive]}>
                            {f.label}
                        </Text>
                    </TouchableOpacity>
                ))}
            </View>

            <Text style={styles.resultCount}>{filtered.length} phòng</Text>
        </View>
    );

    return (
        <View style={styles.container}>
            {/* Header — thêm nút back */}
            <View style={styles.topBar}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
                    <Text style={styles.backBtnText}>←</Text>
                </TouchableOpacity>
                <Text style={styles.title}>Quản lý phòng</Text>
                <TouchableOpacity
                    style={styles.addBtn}
                    onPress={() => navigation.navigate('RoomForm', { room: null })}
                >
                    <Text style={styles.addBtnText}>+ Thêm</Text>
                </TouchableOpacity>
            </View>

            {isLoading ? (
                <ActivityIndicator style={{ flex: 1 }} color={APP_COLORS.primary} />
            ) : (
                <FlatList
                    data={filtered}
                    keyExtractor={(item) => item.roomId}
                    renderItem={({ item }) => (
                        <RoomCard
                            room={item}
                            onPress={() => navigation.navigate('RoomDetail', { roomId: item.roomId })}
                            onLongPress={() => navigation.navigate('RoomForm', { room: item })}
                        />
                    )}
                    ListHeaderComponent={renderHeader}
                    ListEmptyComponent={
                        <View style={styles.empty}>
                            <Text style={styles.emptyIcon}>🚪</Text>
                            <Text style={styles.emptyText}>Không có phòng nào</Text>
                        </View>
                    }
                    contentContainerStyle={styles.list}
                    showsVerticalScrollIndicator={false}
                />
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: APP_COLORS.grayLight },
    topBar: {
        flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
        backgroundColor: APP_COLORS.white, paddingHorizontal: 16,
        paddingTop: 56, paddingBottom: 16,
        borderBottomWidth: 1, borderBottomColor: APP_COLORS.border,
    },
    backBtn: { width: 36, justifyContent: 'center' },
    backBtnText: { fontSize: 22, color: APP_COLORS.primary },
    title: { fontSize: 20, fontFamily: FONTS.bold, color: APP_COLORS.text, flex: 1, textAlign: 'center' },
    addBtn: { backgroundColor: APP_COLORS.primary, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 7 },
    addBtnText: { color: '#fff', fontFamily: FONTS.semiBold, fontSize: 13 },
    list: { padding: 16 },
    statsRow: { flexDirection: 'row', gap: 10, marginBottom: 14 },
    statBox: { flex: 1, backgroundColor: APP_COLORS.grayLight, borderRadius: 10, padding: 12, alignItems: 'center' },
    statNum: { fontSize: 22, fontFamily: FONTS.bold, color: APP_COLORS.text },
    statLabel: { fontSize: 11, color: APP_COLORS.textMuted, marginTop: 2 },
    searchBox: {
        flexDirection: 'row', alignItems: 'center',
        backgroundColor: APP_COLORS.white, borderRadius: 10,
        paddingHorizontal: 12, paddingVertical: 10,
        borderWidth: 1, borderColor: APP_COLORS.border, marginBottom: 12,
    },
    searchIcon: { fontSize: 16, marginRight: 8 },
    searchInput: { flex: 1, fontSize: 15, color: APP_COLORS.text },
    filterRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
    filterBtn: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 20, backgroundColor: APP_COLORS.white, borderWidth: 1, borderColor: APP_COLORS.border },
    filterBtnActive: { backgroundColor: APP_COLORS.primary, borderColor: APP_COLORS.primary },
    filterText: { fontSize: 13, color: APP_COLORS.textMuted },
    filterTextActive: { color: '#fff', fontFamily: FONTS.semiBold },
    resultCount: { fontSize: 13, color: APP_COLORS.textMuted, marginBottom: 4 },
    empty: { alignItems: 'center', marginTop: 60 },
    emptyIcon: { fontSize: 48, marginBottom: 12 },
    emptyText: { fontSize: 16, color: APP_COLORS.textMuted },
});
