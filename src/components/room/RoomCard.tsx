// src/components/room/RoomCard.tsx

import React from 'react';
import {
    View, Text, Image, TouchableOpacity, StyleSheet,
} from 'react-native';
import { Room } from '../../types';
import { APP_COLORS, FONTS } from '../../config/constants';
import { StatusBadge } from '../common/Badge';

interface Props {
    room: Room;
    onPress: () => void;
    onLongPress?: () => void;
}

const DIRECTION_MAP: Record<string, string> = {
    north: 'Bắc', south: 'Nam', east: 'Đông', west: 'Tây',
};

export default function RoomCard({ room, onPress, onLongPress }: Props) {
    return (
        <TouchableOpacity
            style={styles.card}
            onPress={onPress}
            onLongPress={onLongPress}
            activeOpacity={0.88}
        >
            {/* Ảnh phòng */}
            <View style={styles.imageBox}>
                {room.images?.[0] ? (
                    <Image
                        source={{ uri: room.images[0] }}
                        style={styles.image}
                        resizeMode="cover"
                    />
                ) : (
                    <View style={[styles.image, styles.imagePlaceholder]}>
                        <Text style={{ fontSize: 40 }}>🚪</Text>
                        <Text style={styles.noImageText}>Chưa có ảnh</Text>
                    </View>
                )}

                {/* Badge số ảnh */}
                {(room.images?.length ?? 0) > 1 && (
                    <View style={styles.photoCount}>
                        <Text style={styles.photoCountText}>
                            +{room.images.length - 1} ảnh
                        </Text>
                    </View>
                )}
            </View>

            {/* Thông tin */}
            <View style={styles.body}>
                {/* Dòng 1: số phòng + badge */}
                <View style={styles.row}>
                    <Text style={styles.roomNum}>Phòng {room.roomNumber}</Text>
                    <StatusBadge status={room.status} />
                </View>

                {/* Giá */}
                <Text style={styles.price}>
                    {room.monthlyRent.toLocaleString('vi-VN')}₫
                    <Text style={styles.priceSub}> /tháng</Text>
                </Text>

                {/* Chips thông tin */}
                <View style={styles.chips}>
                    <Chip icon="📐" text={`${room.area} m²`} />
                    <Chip icon="👤" text={`${room.currentTenants}/${room.maxTenants}`} />
                    <Chip icon="🏢" text={`Tầng ${room.floor}`} />
                    <Chip icon="🧭" text={DIRECTION_MAP[room.direction] ?? room.direction} />
                </View>
            </View>
        </TouchableOpacity>
    );
}

function Chip({ icon, text }: { icon: string; text: string }) {
    return (
        <View style={chipStyles.chip}>
            <Text style={chipStyles.icon}>{icon}</Text>
            <Text style={chipStyles.text}>{text}</Text>
        </View>
    );
}

const chipStyles = StyleSheet.create({
    chip: {
        flexDirection: 'row', alignItems: 'center', gap: 3,
        backgroundColor: '#F9FAFB', borderRadius: 6,
        paddingHorizontal: 8, paddingVertical: 4,
        borderWidth: 0.5, borderColor: '#E5E7EB',
    },
    icon: { fontSize: 12 },
    text: { fontSize: 12, color: APP_COLORS.textMuted },
});

const styles = StyleSheet.create({
    card: {
        backgroundColor: '#FFFFFF', borderRadius: 14,
        marginBottom: 14, overflow: 'hidden',
        elevation: 2,
        shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.08, shadowRadius: 6,
    },
    imageBox: { position: 'relative' },
    image: { width: '100%', height: 165, backgroundColor: '#F3F4F6' },
    imagePlaceholder: { justifyContent: 'center', alignItems: 'center' },
    noImageText: { fontSize: 13, color: APP_COLORS.textMuted },
    photoCount: {
        position: 'absolute', top: 10, right: 10,
        backgroundColor: 'rgba(0,0,0,0.55)',
        borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3,
    },
    photoCountText: { color: '#fff', fontSize: 11 },
    body: { padding: 14 },
    row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
    roomNum: { fontSize: 18, fontFamily: FONTS.bold, color: APP_COLORS.text },
    price: { fontSize: 19, fontFamily: FONTS.bold, color: APP_COLORS.primary, marginBottom: 10 },
    priceSub: { fontSize: 13, fontFamily: FONTS.regular, color: APP_COLORS.textMuted },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});
