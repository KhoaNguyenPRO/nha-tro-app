import React, { useEffect, useState } from 'react';
import {
    View, Text, ScrollView, Image, TouchableOpacity,
    StyleSheet, Alert, Dimensions,
} from 'react-native';
import { getRoomById, updateRoomStatus, deleteRoom } from '../../../services/room.service';
import { Room } from '../../../types';
import { APP_COLORS, FONTS } from '../../../config/constants';

const { width } = Dimensions.get('window');

const STATUS_OPTIONS: { key: Room['status']; label: string; color: string }[] = [
    { key: 'available', label: 'Còn trống', color: APP_COLORS.success },
    { key: 'rented', label: 'Đang thuê', color: APP_COLORS.primary },
    { key: 'maintenance', label: 'Bảo trì', color: APP_COLORS.warning },
    { key: 'reserved', label: 'Đã đặt', color: '#92400E' },
];

export default function RoomDetailScreen({ navigation, route }: any) {
    const { roomId } = route.params;
    const [room, setRoom] = useState<Room | null>(null);
    const [currentImageIndex, setCurrentImageIndex] = useState(0);

    useEffect(() => {
        getRoomById(roomId).then(setRoom);
    }, [roomId]);

    if (!room) return null;

    const handleChangeStatus = () => {
        Alert.alert('Đổi trạng thái phòng', 'Chọn trạng thái mới:', [
            ...STATUS_OPTIONS.map((s) => ({
                text: s.label,
                onPress: async () => {
                    await updateRoomStatus(roomId, s.key);
                    setRoom((r) => r ? { ...r, status: s.key } : r);
                },
            })),
            { text: 'Hủy', style: 'cancel' },
        ]);
    };

    const handleDelete = () => {
        Alert.alert('Xóa phòng', 'Hành động này không thể hoàn tác. Tiếp tục?', [
            { text: 'Hủy', style: 'cancel' },
            {
                text: 'Xóa', style: 'destructive',
                onPress: async () => {
                    await deleteRoom(room);
                    navigation.goBack();
                },
            },
        ]);
    };

    const statusCfg = STATUS_OPTIONS.find((s) => s.key === room.status)!;

    return (
        <View style={{ flex: 1, backgroundColor: APP_COLORS.grayLight }}>
            <ScrollView showsVerticalScrollIndicator={false}>

                {/* Gallery ảnh phòng */}
                <View style={styles.gallery}>
                    <Image
                        source={{ uri: room.images[currentImageIndex] }}
                        style={styles.mainImage}
                        resizeMode="cover"
                    />
                    {room.images.length > 1 && (
                        <View style={styles.thumbnails}>
                            {room.images.map((img, idx) => (
                                <TouchableOpacity key={idx} onPress={() => setCurrentImageIndex(idx)}>
                                    <Image
                                        source={{ uri: img }}
                                        style={[styles.thumb, idx === currentImageIndex && styles.thumbActive]}
                                    />
                                </TouchableOpacity>
                            ))}
                        </View>
                    )}
                    <TouchableOpacity style={styles.backOverlay} onPress={() => navigation.goBack()}>
                        <Text style={styles.backOverlayText}>←</Text>
                    </TouchableOpacity>
                </View>

                <View style={styles.content}>
                    {/* Tiêu đề */}
                    <View style={styles.titleRow}>
                        <View>
                            <Text style={styles.roomNum}>Phòng {room.roomNumber}</Text>
                            <Text style={styles.building}>Tầng {room.floor} • {room.area} m²</Text>
                        </View>
                        <TouchableOpacity
                            style={[styles.statusPill, { borderColor: statusCfg.color }]}
                            onPress={handleChangeStatus}
                        >
                            <Text style={[styles.statusPillText, { color: statusCfg.color }]}>
                                {statusCfg.label}
                            </Text>
                        </TouchableOpacity>
                    </View>

                    {/* Giá */}
                    <Text style={styles.price}>
                        {room.monthlyRent.toLocaleString('vi-VN')}₫/tháng
                    </Text>
                    <Text style={styles.deposit}>
                        Đặt cọc: {room.depositAmount.toLocaleString('vi-VN')}₫
                    </Text>

                    {/* Info grid */}
                    <View style={styles.infoGrid}>
                        {[
                            { label: 'Loại phòng', value: room.roomType },
                            { label: 'Hướng', value: room.direction },
                            { label: 'Số người', value: `${room.currentTenants}/${room.maxTenants}` },
                            { label: 'Mã ĐH điện', value: room.electricMeterCode },
                            { label: 'Mã ĐH nước', value: room.waterMeterCode },
                            { label: 'Chỉ số điện', value: `${room.currentElectricReading} kWh` },
                            { label: 'Chỉ số nước', value: `${room.currentWaterReading} m³` },
                        ].map((item) => (
                            <View key={item.label} style={styles.infoItem}>
                                <Text style={styles.infoLabel}>{item.label}</Text>
                                <Text style={styles.infoValue}>{item.value}</Text>
                            </View>
                        ))}
                    </View>

                    {/* Mô tả */}
                    {room.description ? (
                        <View style={styles.section}>
                            <Text style={styles.sectionTitle}>Mô tả</Text>
                            <Text style={styles.descText}>{room.description}</Text>
                        </View>
                    ) : null}

                    {/* Hành động chính */}
                    <View style={styles.actionRow}>
                        <TouchableOpacity
                            style={[styles.actionBtn, { backgroundColor: APP_COLORS.primaryLight }]}
                            onPress={() => navigation.navigate('RoomForm', { room })}
                        >
                            <Text style={[styles.actionBtnText, { color: APP_COLORS.primary }]}>
                                ✏️ Chỉnh sửa
                            </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={[styles.actionBtn, { backgroundColor: APP_COLORS.dangerLight }]}
                            onPress={handleDelete}
                        >
                            <Text style={[styles.actionBtnText, { color: APP_COLORS.danger }]}>
                                🗑️ Xóa phòng
                            </Text>
                        </TouchableOpacity>
                    </View>

                    {/* THÊM MỚI: Nút quản lý tiện nghi */}
                    <TouchableOpacity
                        style={styles.amenityBtn}
                        onPress={() => navigation.navigate('RoomAmenity', {
                            roomId: room.roomId,
                            roomNumber: room.roomNumber,
                            buildingId: room.buildingId ?? 'building_default',
                        })}
                    >
                        <Text style={styles.amenityBtnIcon}>🛋️</Text>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.amenityBtnTitle}>Quản lý tiện nghi</Text>
                            <Text style={styles.amenityBtnSub}>Điều hòa, nóng lạnh, tủ lạnh...</Text>
                        </View>
                        <Text style={styles.amenityBtnArrow}>›</Text>
                    </TouchableOpacity>

                </View>
            </ScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    gallery: { position: 'relative' },
    mainImage: { width, height: 260 },
    thumbnails: { flexDirection: 'row', gap: 8, padding: 10, backgroundColor: '#000' },
    thumb: { width: 56, height: 42, borderRadius: 6, opacity: 0.6 },
    thumbActive: { opacity: 1, borderWidth: 2, borderColor: '#fff' },
    backOverlay: {
        position: 'absolute', top: 48, left: 16,
        backgroundColor: 'rgba(0,0,0,0.45)',
        width: 36, height: 36, borderRadius: 18,
        justifyContent: 'center', alignItems: 'center',
    },
    backOverlayText: { color: '#fff', fontSize: 18 },

    content: { padding: 16 },
    titleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 },
    roomNum: { fontSize: 22, fontFamily: FONTS.bold, color: APP_COLORS.text },
    building: { fontSize: 13, color: APP_COLORS.textMuted, marginTop: 2 },
    statusPill: { borderWidth: 1.5, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 6 },
    statusPillText: { fontSize: 13, fontFamily: FONTS.semiBold },
    price: { fontSize: 20, fontFamily: FONTS.bold, color: APP_COLORS.primary, marginBottom: 2 },
    deposit: { fontSize: 13, color: APP_COLORS.textMuted, marginBottom: 16 },

    infoGrid: {
        flexDirection: 'row', flexWrap: 'wrap', gap: 0,
        backgroundColor: APP_COLORS.white, borderRadius: 12,
        overflow: 'hidden', marginBottom: 16,
        borderWidth: 1, borderColor: APP_COLORS.border,
    },
    infoItem: { width: '50%', padding: 12, borderRightWidth: 1, borderBottomWidth: 1, borderColor: APP_COLORS.border },
    infoLabel: { fontSize: 11, color: APP_COLORS.textMuted, marginBottom: 2 },
    infoValue: { fontSize: 14, fontFamily: FONTS.semiBold, color: APP_COLORS.text },

    section: { backgroundColor: APP_COLORS.white, borderRadius: 12, padding: 14, marginBottom: 14 },
    sectionTitle: { fontSize: 14, fontFamily: FONTS.bold, color: APP_COLORS.text, marginBottom: 8 },
    descText: { fontSize: 14, color: APP_COLORS.textMuted, lineHeight: 22 },

    actionRow: { flexDirection: 'row', gap: 12, marginTop: 8, marginBottom: 12 },
    actionBtn: { flex: 1, borderRadius: 10, paddingVertical: 14, alignItems: 'center' },
    actionBtnText: { fontSize: 14, fontFamily: FONTS.semiBold },

    // Nút tiện nghi
    amenityBtn: {
        flexDirection: 'row', alignItems: 'center', gap: 12,
        backgroundColor: '#FFFFFF', borderRadius: 14, padding: 16,
        marginBottom: 8, elevation: 2,
        borderWidth: 1, borderColor: '#E5E7EB',
    },
    amenityBtnIcon: { fontSize: 28 },
    amenityBtnTitle: { fontSize: 15, fontFamily: FONTS.bold, color: APP_COLORS.text },
    amenityBtnSub: { fontSize: 12, color: APP_COLORS.textMuted, marginTop: 2 },
    amenityBtnArrow: { fontSize: 22, color: APP_COLORS.textMuted },
});
