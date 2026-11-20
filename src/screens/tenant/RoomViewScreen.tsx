// src/screens/tenant/RoomViewScreen.tsx
// Tenant xem chi tiết phòng + tiện nghi + chỉ số điện nước

import React, { useEffect, useState } from 'react';
import {
    View, Text, ScrollView, Image, TouchableOpacity,
    StyleSheet, Dimensions, ActivityIndicator,
} from 'react-native';
import {
    collection, query, where, getDocs,
} from 'firebase/firestore';

import { db } from '../../config/firebase';
import { APP_COLORS, FONTS } from '../../config/constants';
import { Room, Contract } from '../../types';

const { width } = Dimensions.get('window');

const CONDITION_CFG: Record<string, { label: string; color: string }> = {
    new: { label: 'Mới', color: '#16A34A' },
    good: { label: 'Tốt', color: '#2563EB' },
    fair: { label: 'Bình thường', color: '#D97706' },
    poor: { label: 'Cần thay', color: '#DC2626' },
};

interface Amenity {
    amenityId: string;
    name: string;
    icon: string;
    brand?: string;
    model?: string;
    quantity: number;
    condition: string;
    note?: string;
}

export default function RoomViewScreen({ navigation, route }: any) {
    const { room, contract }: { room: Room; contract: Contract } = route.params;

    const [amenities, setAmenities] = useState<Amenity[]>([]);
    const [imgIndex, setImgIndex] = useState(0);
    const [loadingAmn, setLoadingAmn] = useState(true);

    useEffect(() => {
        (async () => {
            try {
                const snap = await getDocs(query(
                    collection(db, 'room_amenities'),
                    where('roomId', '==', room.roomId),
                ));
                setAmenities(snap.docs.map((d) => ({ amenityId: d.id, ...d.data() } as Amenity)));
            } catch (e) {
                console.error(e);
            } finally {
                setLoadingAmn(false);
            }
        })();
    }, [room.roomId]);

    const amtFmt = (n: number) => n.toLocaleString('vi-VN') + '₫';

    // ✅ FIX: navigate truyền đủ roomId + buildingId để IncidentReportScreen biết báo cáo cho phòng nào
    const handleReportIncident = () => {
        navigation.navigate('Incidents', {
            roomId: room.roomId,
            buildingId: room.buildingId,
            roomNumber: room.roomNumber,
        });
    };

    return (
        <View style={{ flex: 1, backgroundColor: '#F9FAFB' }}>
            <ScrollView showsVerticalScrollIndicator={false}>

                {/* ── Gallery ── */}
                <View>
                    {room.images?.[0] ? (
                        <Image
                            source={{ uri: room.images[imgIndex] }}
                            style={styles.mainImg}
                            resizeMode="cover"
                        />
                    ) : (
                        <View style={[styles.mainImg, styles.mainImgPlaceholder]}>
                            <Text style={{ fontSize: 60 }}>🚪</Text>
                            <Text style={{ color: '#9CA3AF', marginTop: 8 }}>Chưa có ảnh phòng</Text>
                        </View>
                    )}

                    {(room.images?.length ?? 0) > 1 && (
                        <ScrollView
                            horizontal
                            showsHorizontalScrollIndicator={false}
                            style={styles.thumbRow}
                        >
                            {room.images.map((img, i) => (
                                <TouchableOpacity key={i} onPress={() => setImgIndex(i)}>
                                    <Image
                                        source={{ uri: img }}
                                        style={[styles.thumb, i === imgIndex && styles.thumbActive]}
                                    />
                                </TouchableOpacity>
                            ))}
                        </ScrollView>
                    )}

                    <TouchableOpacity style={styles.backOverlay} onPress={() => navigation.goBack()}>
                        <Text style={styles.backOverlayText}>←</Text>
                    </TouchableOpacity>
                </View>

                <View style={styles.content}>

                    {/* ── Tiêu đề ── */}
                    <View style={styles.titleRow}>
                        <View>
                            <Text style={styles.roomTitle}>Phòng {room.roomNumber}</Text>
                            <Text style={styles.roomSub}>
                                Tầng {room.floor} · {room.area} m² · {room.direction}
                            </Text>
                        </View>
                        <View style={styles.rentedBadge}>
                            <Text style={styles.rentedText}>Đang thuê</Text>
                        </View>
                    </View>

                    <Text style={styles.price}>
                        {amtFmt(room.monthlyRent)}
                        <Text style={styles.priceSub}>/tháng</Text>
                    </Text>

                    {/* ── Thông tin phòng ── */}
                    <View style={styles.section}>
                        <Text style={styles.sectionTitle}>📋 Thông tin phòng</Text>
                        <InfoRow label="Loại phòng" value={room.roomType} />
                        <InfoRow label="Số người tối đa" value={`${room.maxTenants} người`} />
                        <InfoRow label="Đặt cọc" value={amtFmt(room.depositAmount)} />
                        <InfoRow label="Giá điện" value={`${amtFmt(contract?.electricPrice ?? 0)}/kWh`} />
                        <InfoRow label="Giá nước" value={`${amtFmt(contract?.waterPrice ?? 0)}/m³`} />
                        <InfoRow label="Ngày đóng tiền" value={`Ngày ${contract?.paymentDueDay ?? '?'} hàng tháng`} />
                    </View>

                    {/* ── Chỉ số điện nước ── */}
                    <View style={styles.section}>
                        <Text style={styles.sectionTitle}>📊 Chỉ số hiện tại</Text>
                        <View style={styles.meterGrid}>
                            <View style={[styles.meterBox, { borderColor: '#F59E0B' }]}>
                                <Text style={styles.meterIcon}>⚡</Text>
                                <Text style={styles.meterLabel}>Điện hiện tại</Text>
                                <Text style={styles.meterValue}>{room.currentElectricReading ?? 0}</Text>
                                <Text style={styles.meterUnit}>kWh</Text>
                            </View>
                            <View style={[styles.meterBox, { borderColor: '#3B82F6' }]}>
                                <Text style={styles.meterIcon}>💧</Text>
                                <Text style={styles.meterLabel}>Nước hiện tại</Text>
                                <Text style={styles.meterValue}>{room.currentWaterReading ?? 0}</Text>
                                <Text style={styles.meterUnit}>m³</Text>
                            </View>
                        </View>
                        <View style={styles.meterCodeRow}>
                            <Text style={styles.meterCodeLabel}>
                                Mã đồng hồ điện:{' '}
                                <Text style={styles.meterCodeValue}>{room.electricMeterCode ?? '---'}</Text>
                            </Text>
                            <Text style={styles.meterCodeLabel}>
                                Mã đồng hồ nước:{' '}
                                <Text style={styles.meterCodeValue}>{room.waterMeterCode ?? '---'}</Text>
                            </Text>
                        </View>
                    </View>

                    {/* ── Tiện nghi ── */}
                    <View style={styles.section}>
                        <Text style={styles.sectionTitle}>🛋️ Tiện nghi phòng</Text>
                        {loadingAmn ? (
                            <ActivityIndicator color={APP_COLORS.primary} style={{ marginVertical: 12 }} />
                        ) : amenities.length === 0 ? (
                            <Text style={styles.noAmenity}>Chưa có thông tin tiện nghi</Text>
                        ) : (
                            <View style={styles.amenityGrid}>
                                {amenities.map((a) => {
                                    const cond = CONDITION_CFG[a.condition] ?? CONDITION_CFG.good;
                                    return (
                                        <View key={a.amenityId} style={styles.amenityCard}>
                                            <Text style={styles.amenityIcon}>{a.icon}</Text>
                                            <Text style={styles.amenityName}>{a.name}</Text>
                                            <Text style={styles.amenityQty}>x{a.quantity}</Text>
                                            <View style={[styles.condBadge, { backgroundColor: cond.color + '20' }]}>
                                                <Text style={[styles.condText, { color: cond.color }]}>
                                                    {cond.label}
                                                </Text>
                                            </View>
                                            {a.brand ? (
                                                <Text style={styles.amenityBrand}>{a.brand}</Text>
                                            ) : null}
                                        </View>
                                    );
                                })}
                            </View>
                        )}
                    </View>

                    {/* ── Mô tả ── */}
                    {room.description ? (
                        <View style={styles.section}>
                            <Text style={styles.sectionTitle}>📝 Mô tả</Text>
                            <Text style={styles.descText}>{room.description}</Text>
                        </View>
                    ) : null}

                    {/* ── Nút báo sự cố ── */}
                    {/*
                     * ✅ FIX:
                     *   - Gọi handleReportIncident thay vì navigate inline
                     *   - Truyền roomId, buildingId, roomNumber để IncidentReportScreen
                     *     tự động điền thông tin phòng, không cần tenant chọn lại
                     *)
                    */}
                    <TouchableOpacity
                        style={styles.incidentBtn}
                        onPress={handleReportIncident}
                        activeOpacity={0.75}
                    >
                        <Text style={styles.incidentBtnIcon}>🔧</Text>
                        <Text style={styles.incidentBtnText}>Báo sự cố / Hỏng hóc trong phòng</Text>
                        <Text style={{ fontSize: 18, color: APP_COLORS.primary }}>›</Text>
                    </TouchableOpacity>

                </View>
            </ScrollView>
        </View>
    );
}

// ── Helper component ──────────────────────────────────────
function InfoRow({ label, value }: { label: string; value: string }) {
    return (
        <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>{label}</Text>
            <Text style={styles.infoValue}>{value}</Text>
        </View>
    );
}

// ── Styles ────────────────────────────────────────────────
const styles = StyleSheet.create({
    mainImg: { width, height: 240, backgroundColor: '#F3F4F6' },
    mainImgPlaceholder: { justifyContent: 'center', alignItems: 'center' },
    thumbRow: { backgroundColor: '#111', paddingVertical: 8, paddingHorizontal: 10 },
    thumb: { width: 60, height: 44, borderRadius: 6, marginRight: 8, opacity: 0.6 },
    thumbActive: { opacity: 1, borderWidth: 2, borderColor: '#fff' },
    backOverlay: {
        position: 'absolute', top: 48, left: 16,
        backgroundColor: 'rgba(0,0,0,0.45)',
        width: 36, height: 36, borderRadius: 18,
        justifyContent: 'center', alignItems: 'center',
    },
    backOverlayText: { color: '#fff', fontSize: 18 },

    content: { padding: 16 },
    titleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 6 },
    roomTitle: { fontSize: 22, fontFamily: FONTS.bold, color: APP_COLORS.text },
    roomSub: { fontSize: 13, color: APP_COLORS.textMuted, marginTop: 2 },
    rentedBadge: { backgroundColor: '#EFF6FF', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 5 },
    rentedText: { fontSize: 12, color: APP_COLORS.primary, fontFamily: FONTS.bold },
    price: { fontSize: 24, fontFamily: FONTS.bold, color: APP_COLORS.primary, marginBottom: 14 },
    priceSub: { fontSize: 14, fontFamily: FONTS.regular, color: APP_COLORS.textMuted },

    section: { backgroundColor: '#FFFFFF', borderRadius: 14, padding: 16, marginBottom: 12, elevation: 2 },
    sectionTitle: {
        fontSize: 14, fontFamily: FONTS.bold, color: APP_COLORS.text,
        marginBottom: 12, paddingLeft: 10,
        borderLeftWidth: 3, borderLeftColor: APP_COLORS.primary,
    },

    infoRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 9, borderBottomWidth: 0.5, borderBottomColor: '#F3F4F6' },
    infoLabel: { fontSize: 13, color: APP_COLORS.textMuted },
    infoValue: { fontSize: 13, fontFamily: FONTS.semiBold, color: APP_COLORS.text },

    meterGrid: { flexDirection: 'row', gap: 12, marginBottom: 12 },
    meterBox: { flex: 1, alignItems: 'center', borderRadius: 12, borderWidth: 1.5, paddingVertical: 14, backgroundColor: '#FAFAFA' },
    meterIcon: { fontSize: 24, marginBottom: 4 },
    meterLabel: { fontSize: 11, color: APP_COLORS.textMuted },
    meterValue: { fontSize: 26, fontFamily: FONTS.bold, color: APP_COLORS.text, marginTop: 4 },
    meterUnit: { fontSize: 12, color: APP_COLORS.textMuted },
    meterCodeRow: { gap: 4 },
    meterCodeLabel: { fontSize: 12, color: APP_COLORS.textMuted },
    meterCodeValue: { fontFamily: FONTS.semiBold, color: APP_COLORS.text },

    amenityGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    amenityCard: {
        width: '46%', backgroundColor: '#F9FAFB', borderRadius: 10,
        padding: 12, alignItems: 'center', gap: 4,
        borderWidth: 1, borderColor: '#E5E7EB',
    },
    amenityIcon: { fontSize: 28 },
    amenityName: { fontSize: 12, fontFamily: FONTS.bold, color: APP_COLORS.text, textAlign: 'center' },
    amenityQty: { fontSize: 11, color: APP_COLORS.textMuted },
    condBadge: { borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2 },
    condText: { fontSize: 10, fontFamily: FONTS.bold },
    amenityBrand: { fontSize: 10, color: APP_COLORS.textMuted },
    noAmenity: { fontSize: 13, color: APP_COLORS.textMuted, textAlign: 'center', paddingVertical: 12 },

    descText: { fontSize: 14, color: APP_COLORS.textMuted, lineHeight: 22 },

    incidentBtn: {
        flexDirection: 'row', alignItems: 'center', gap: 10,
        backgroundColor: '#FFF', borderRadius: 14, padding: 16,
        elevation: 2, borderWidth: 1, borderColor: '#E5E7EB', marginBottom: 8,
    },
    incidentBtnIcon: { fontSize: 22 },
    incidentBtnText: { flex: 1, fontSize: 14, fontFamily: FONTS.semiBold, color: APP_COLORS.text },
});
