// src/screens/admin/invoices/InvoiceGenerateScreen.tsx

import React, { useEffect, useState } from 'react';
import {
    View, Text, TextInput, TouchableOpacity,
    StyleSheet, ScrollView, Alert, ActivityIndicator,
    Modal, FlatList,
} from 'react-native';
import { collection, query, where, getDocs } from 'firebase/firestore';

import { useAppSelector } from '../../../store';
import { APP_COLORS, COLLECTIONS } from '../../../config/constants';
import { db } from '../../../config/firebase';
import { getRoomById } from '../../../services/room.service';
import { getActiveContractByRoom } from '../../../services/contract.service';
import { generateMonthlyInvoice } from '../../../services/invoice.service';
import { notifyNewInvoice } from '../../../services/notification.service'; // ✅ Thêm
import { Room, Contract } from '../../../types';
import { format } from 'date-fns';

const BUILDING_ID = 'building_default';
const CURRENT_MONTH = format(new Date(), 'yyyy-MM');

export default function InvoiceGenerateScreen({ navigation, route }: any) {
    const { roomId: initRoomId } = route.params ?? {};
    const { user } = useAppSelector((s) => s.auth);

    const [room, setRoom] = useState<Room | null>(null);
    const [contract, setContract] = useState<Contract | null>(null);
    const [isLoading, setIsLoading] = useState(!!initRoomId);
    const [isSaving, setIsSaving] = useState(false);

    // Room picker
    const [showPicker, setShowPicker] = useState(!initRoomId);
    const [rentedRooms, setRentedRooms] = useState<Room[]>([]);
    const [loadingRooms, setLoadingRooms] = useState(false);

    // Dịch vụ active của phòng
    const [services, setServices] = useState<{ serviceId: string; name: string; icon: string; unitPrice: number; unit: string; type: string }[]>([]);
    const [loadingServices, setLoadingServices] = useState(false);

    // Chỉ số
    const [eStart, setEStart] = useState('0');
    const [eEnd, setEEnd] = useState('');
    const [wStart, setWStart] = useState('0');
    const [wEnd, setWEnd] = useState('');

    useEffect(() => { loadRentedRooms(); }, []);
    useEffect(() => { if (initRoomId) loadRoom(initRoomId); }, [initRoomId]);

    const loadRentedRooms = async () => {
        setLoadingRooms(true);
        try {
            const snap = await getDocs(query(
                collection(db, COLLECTIONS.ROOMS),
                where('buildingId', '==', BUILDING_ID),
                where('status', '==', 'rented')
            ));
            setRentedRooms(snap.docs.map((d) => ({ roomId: d.id, ...d.data() } as Room)));
        } catch (e) { console.error('Load rented rooms:', e); }
        finally { setLoadingRooms(false); }
    };

    const loadRoom = async (id: string) => {
        setIsLoading(true);
        try {
            const r = await getRoomById(id);
            const c = await getActiveContractByRoom(id);
            setRoom(r);
            setContract(c);
            if (r) {
                setEStart(String(r.currentElectricReading ?? 0));
                setWStart(String(r.currentWaterReading ?? 0));
            }
            setEEnd('');
            setWEnd('');
            await loadServices(id);
        } catch (e) { console.error('Load room:', e); }
        finally { setIsLoading(false); }
    };

    const loadServices = async (id: string) => {
        setLoadingServices(true);
        try {
            const rsSnap = await getDocs(query(
                collection(db, 'room_services'),
                where('roomId', '==', id),
                where('isActive', '==', true)
            ));
            const roomSvcIds = rsSnap.docs.map(d => ({
                serviceId: d.data().serviceId,
                customPrice: d.data().customPrice ?? null,
            }));

            const defSnap = await getDocs(query(
                collection(db, COLLECTIONS.SERVICES),
                where('buildingId', '==', BUILDING_ID),
                where('isActive', '==', true),
                where('isDefault', '==', true)
            ));

            const allSvcs: { serviceId: string; name: string; icon: string; unitPrice: number; unit: string; type: string }[] = [];

            for (const rs of roomSvcIds) {
                const svcSnap = await getDocs(query(
                    collection(db, COLLECTIONS.SERVICES),
                    where('__name__', '==', rs.serviceId)
                ));
                if (!svcSnap.empty) {
                    const s = svcSnap.docs[0].data();
                    if (s.type !== 'utility') {
                        allSvcs.push({
                            serviceId: svcSnap.docs[0].id,
                            name: s.name,
                            icon: s.icon ?? '⚙️',
                            unitPrice: rs.customPrice ?? s.unitPrice,
                            unit: s.unit,
                            type: s.type,
                        });
                    }
                }
            }

            defSnap.docs.forEach(d => {
                const s = d.data();
                const alreadyIn = allSvcs.some(x => x.serviceId === d.id);
                if (!alreadyIn && s.type !== 'utility') {
                    allSvcs.push({
                        serviceId: d.id,
                        name: s.name,
                        icon: s.icon ?? '⚙️',
                        unitPrice: s.unitPrice,
                        unit: s.unit,
                        type: s.type,
                    });
                }
            });

            setServices(allSvcs);
        } catch (e) { console.error('loadServices:', e); }
        finally { setLoadingServices(false); }
    };

    const selectRoom = (r: Room) => {
        setShowPicker(false);
        loadRoom(r.roomId);
    };

    const eUsage = Math.max(0, Number(eEnd || 0) - Number(eStart || 0));
    const wUsage = Math.max(0, Number(wEnd || 0) - Number(wStart || 0));
    const eAmt = contract ? eUsage * contract.electricPrice : 0;
    const wAmt = contract ? wUsage * contract.waterPrice : 0;
    const rent = room?.monthlyRent ?? 0;
    const serviceAmt = services.reduce((sum, s) => sum + s.unitPrice, 0);
    const total = rent + eAmt + wAmt + serviceAmt;

    const handleGenerate = async () => {
        if (!room || !contract) { Alert.alert('Lỗi', 'Vui lòng chọn phòng trước.'); return; }
        if (!eEnd.trim() || !wEnd.trim()) { Alert.alert('Thiếu chỉ số', 'Nhập chỉ số cuối tháng cho cả điện và nước.'); return; }
        if (Number(eEnd) < Number(eStart)) { Alert.alert('Lỗi', 'Chỉ số điện cuối tháng phải ≥ đầu tháng.'); return; }
        if (Number(wEnd) < Number(wStart)) { Alert.alert('Lỗi', 'Chỉ số nước cuối tháng phải ≥ đầu tháng.'); return; }

        setIsSaving(true);
        try {
            const newInvoiceId = await generateMonthlyInvoice({
                room, contract,
                tenantId: contract.tenantId,
                buildingId: room.buildingId ?? BUILDING_ID,
                month: CURRENT_MONTH,
                electricStart: Number(eStart),
                electricEnd: Number(eEnd),
                waterStart: Number(wStart),
                waterEnd: Number(wEnd),
                additionalServices: services.map(s => ({
                    serviceId: s.serviceId,
                    name: s.name,
                    serviceName: s.name,
                    unit: s.unit,
                    quantity: 1,
                    unitPrice: s.unitPrice,
                    totalPrice: s.unitPrice,
                    description: `${s.name}: ${s.unitPrice.toLocaleString('vi-VN')}₫/${s.unit}`,
                })) as any[],
                generatedBy: user!.uid,
            });

            // ✅ Gửi push notification cho tenant
            await notifyNewInvoice({
                tenantId: contract.tenantId,
                month: CURRENT_MONTH,
                totalAmount: total,
                invoiceId: newInvoiceId ?? 'new',
            });

            Alert.alert('✅ Thành công', `Đã tạo hóa đơn tháng ${CURRENT_MONTH} cho phòng ${room.roomNumber}.`, [
                { text: 'OK', onPress: () => navigation.goBack() },
            ]);
        } catch (e: any) {
            Alert.alert('❌ Lỗi', e.message);
        } finally {
            setIsSaving(false);
        }
    };

    const NumBox = ({ label, value, onChange, readonly }: {
        label: string; value: string; onChange: (v: string) => void; readonly?: boolean;
    }) => (
        <View style={styles.numField}>
            <Text style={styles.numLabel}>{label}</Text>
            <TextInput
                style={[styles.numInput, readonly && styles.numInputReadonly]}
                value={value} onChangeText={onChange}
                keyboardType="numeric" placeholder="0"
                placeholderTextColor={APP_COLORS.textMuted}
                editable={!readonly}
            />
        </View>
    );

    return (
        <View style={{ flex: 1, backgroundColor: '#F9FAFB' }}>
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()}>
                    <Text style={styles.backBtn}>← Quay lại</Text>
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Tạo hóa đơn</Text>
                <View style={{ width: 70 }} />
            </View>

            {isLoading ? (
                <View style={styles.loadCenter}>
                    <ActivityIndicator size="large" color={APP_COLORS.primary} />
                    <Text style={{ color: APP_COLORS.textMuted, marginTop: 8 }}>Đang tải...</Text>
                </View>
            ) : (
                <ScrollView contentContainerStyle={styles.content}>
                    <TouchableOpacity
                        style={room ? styles.roomSelectedCard : styles.roomPickerCard}
                        onPress={() => setShowPicker(true)}
                    >
                        {room ? (
                            <View style={styles.roomSelectedInner}>
                                <Text style={styles.roomSelectedIcon}>🚪</Text>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.roomSelectedName}>Phòng {room.roomNumber}</Text>
                                    <Text style={styles.roomSelectedSub}>Tầng {room.floor} · {room.monthlyRent.toLocaleString('vi-VN')}₫/tháng</Text>
                                </View>
                                <Text style={styles.changeBtn}>Đổi →</Text>
                            </View>
                        ) : (
                            <View style={styles.roomPickerInner}>
                                <Text style={{ fontSize: 28 }}>🚪</Text>
                                <Text style={styles.roomPickerText}>Nhấn để chọn phòng</Text>
                                <Text style={styles.roomPickerSub}>Chỉ hiện phòng đang có người thuê</Text>
                            </View>
                        )}
                    </TouchableOpacity>

                    {room && contract && (
                        <>
                            <View style={styles.section}>
                                <Text style={styles.sectionTitle}>📋 Thông tin</Text>
                                <InfoRow label="Phòng" value={`Phòng ${room.roomNumber}`} />
                                <InfoRow label="Tháng" value={CURRENT_MONTH} highlight />
                                <InfoRow label="Giá thuê" value={`${rent.toLocaleString('vi-VN')}₫`} />
                                <InfoRow label="Giá điện" value={`${contract.electricPrice.toLocaleString('vi-VN')}₫/kWh`} />
                                <InfoRow label="Giá nước" value={`${contract.waterPrice.toLocaleString('vi-VN')}₫/m³`} />
                            </View>

                            <View style={styles.section}>
                                <Text style={styles.sectionTitle}>⚡ Chỉ số điện (kWh)</Text>
                                <View style={styles.meterRow}>
                                    <NumBox label="Đầu tháng" value={eStart} onChange={setEStart} />
                                    <Text style={styles.arrow}>→</Text>
                                    <NumBox label="Cuối tháng *" value={eEnd} onChange={setEEnd} />
                                </View>
                                <View style={[styles.calcBox, eEnd === '' && { opacity: 0.4 }]}>
                                    <Text style={styles.calcText}>
                                        Tiêu thụ: <Text style={{ fontWeight: '700' }}>{eUsage} kWh</Text>
                                        {' × '}{contract.electricPrice.toLocaleString('vi-VN')}₫ ={' '}
                                        <Text style={styles.calcAmt}>{eAmt.toLocaleString('vi-VN')}₫</Text>
                                    </Text>
                                </View>
                            </View>

                            <View style={styles.section}>
                                <Text style={styles.sectionTitle}>💧 Chỉ số nước (m³)</Text>
                                <View style={styles.meterRow}>
                                    <NumBox label="Đầu tháng" value={wStart} onChange={setWStart} />
                                    <Text style={styles.arrow}>→</Text>
                                    <NumBox label="Cuối tháng *" value={wEnd} onChange={setWEnd} />
                                </View>
                                <View style={[styles.calcBox, wEnd === '' && { opacity: 0.4 }]}>
                                    <Text style={styles.calcText}>
                                        Tiêu thụ: <Text style={{ fontWeight: '700' }}>{wUsage} m³</Text>
                                        {' × '}{contract.waterPrice.toLocaleString('vi-VN')}₫ ={' '}
                                        <Text style={styles.calcAmt}>{wAmt.toLocaleString('vi-VN')}₫</Text>
                                    </Text>
                                </View>
                            </View>

                            {(services.length > 0 || loadingServices) && (
                                <View style={styles.section}>
                                    <Text style={styles.sectionTitle}>⚙️ Dịch vụ ({services.length})</Text>
                                    {loadingServices ? (
                                        <ActivityIndicator color={APP_COLORS.primary} />
                                    ) : (
                                        services.map(s => (
                                            <View key={s.serviceId} style={iStyles.row}>
                                                <Text style={iStyles.label}>{s.icon} {s.name}</Text>
                                                <Text style={iStyles.value}>{s.unitPrice.toLocaleString('vi-VN')}₫/{s.unit}</Text>
                                            </View>
                                        ))
                                    )}
                                </View>
                            )}

                            <View style={[styles.section, styles.totalSection]}>
                                <Text style={styles.sectionTitle}>💰 Tổng hóa đơn</Text>
                                <InfoRow label="Tiền thuê" value={`${rent.toLocaleString('vi-VN')}₫`} />
                                <InfoRow label="Tiền điện" value={`${eAmt.toLocaleString('vi-VN')}₫`} />
                                <InfoRow label="Tiền nước" value={`${wAmt.toLocaleString('vi-VN')}₫`} />
                                {serviceAmt > 0 && <InfoRow label="Dịch vụ" value={`${serviceAmt.toLocaleString('vi-VN')}₫`} />}
                                <View style={styles.divider} />
                                <InfoRow label="TỔNG CỘNG" value={`${total.toLocaleString('vi-VN')}₫`} highlight big />
                            </View>

                            <TouchableOpacity
                                style={[styles.saveBtn, isSaving && styles.saveBtnOff]}
                                onPress={handleGenerate}
                                disabled={isSaving}
                            >
                                {isSaving
                                    ? <ActivityIndicator color="#fff" />
                                    : <Text style={styles.saveBtnText}>Tạo hóa đơn tháng {CURRENT_MONTH}</Text>
                                }
                            </TouchableOpacity>
                        </>
                    )}

                    {!room && !isLoading && (
                        <View style={styles.emptyHint}>
                            <Text style={{ fontSize: 40 }}>👆</Text>
                            <Text style={styles.emptyHintText}>Chọn phòng ở trên để bắt đầu tạo hóa đơn</Text>
                        </View>
                    )}
                </ScrollView>
            )}

            <Modal visible={showPicker} animationType="slide" transparent onRequestClose={() => room && setShowPicker(false)}>
                <View style={styles.modalOverlay}>
                    <View style={styles.modalBox}>
                        <View style={styles.modalHeader}>
                            <Text style={styles.modalTitle}>🚪 Chọn phòng tạo hóa đơn</Text>
                            {room && <TouchableOpacity onPress={() => setShowPicker(false)}><Text style={styles.modalClose}>✕</Text></TouchableOpacity>}
                        </View>
                        {loadingRooms ? (
                            <View style={styles.modalLoading}><ActivityIndicator color={APP_COLORS.primary} /></View>
                        ) : rentedRooms.length === 0 ? (
                            <View style={styles.modalLoading}>
                                <Text style={{ fontSize: 40 }}>🏠</Text>
                                <Text style={styles.modalEmptyText}>Không có phòng nào đang thuê</Text>
                            </View>
                        ) : (
                            <FlatList
                                data={rentedRooms}
                                keyExtractor={(r) => r.roomId}
                                style={{ maxHeight: 400 }}
                                renderItem={({ item }) => (
                                    <TouchableOpacity style={styles.roomOption} onPress={() => selectRoom(item)}>
                                        <View style={{ flex: 1 }}>
                                            <Text style={styles.roomOptionNum}>Phòng {item.roomNumber}</Text>
                                            <Text style={styles.roomOptionSub}>Tầng {item.floor} · {item.area}m² · {item.monthlyRent.toLocaleString('vi-VN')}₫/tháng</Text>
                                        </View>
                                        <View style={styles.rentedBadge}><Text style={styles.rentedBadgeText}>Đang thuê</Text></View>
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

function InfoRow({ label, value, highlight, big }: any) {
    return (
        <View style={iStyles.row}>
            <Text style={[iStyles.label, big && { fontSize: 15, fontWeight: '700' }]}>{label}</Text>
            <Text style={[iStyles.value, highlight && { color: APP_COLORS.primary, fontWeight: '700' }, big && { fontSize: 18 }]}>{value}</Text>
        </View>
    );
}

const iStyles = StyleSheet.create({
    row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 7, borderBottomWidth: 0.5, borderColor: '#F3F4F6' },
    label: { fontSize: 13, color: APP_COLORS.textMuted },
    value: { fontSize: 13, fontWeight: '600', color: APP_COLORS.text },
});

const styles = StyleSheet.create({
    header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#fff', paddingHorizontal: 16, paddingTop: 56, paddingBottom: 14, borderBottomWidth: 1, borderBottomColor: '#E5E7EB' },
    backBtn: { fontSize: 15, color: APP_COLORS.primary },
    headerTitle: { fontSize: 17, fontWeight: '700', color: APP_COLORS.text },
    loadCenter: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    content: { padding: 16, paddingBottom: 40 },
    roomPickerCard: { backgroundColor: '#EFF6FF', borderRadius: 14, marginBottom: 14, borderWidth: 2, borderColor: APP_COLORS.primary, borderStyle: 'dashed' },
    roomPickerInner: { padding: 20, alignItems: 'center', gap: 6 },
    roomPickerText: { fontSize: 16, fontWeight: '700', color: APP_COLORS.primary },
    roomPickerSub: { fontSize: 12, color: APP_COLORS.textMuted },
    roomSelectedCard: { backgroundColor: '#F0FDF4', borderRadius: 14, marginBottom: 14, borderWidth: 1.5, borderColor: '#16A34A' },
    roomSelectedInner: { flexDirection: 'row', alignItems: 'center', padding: 14, gap: 12 },
    roomSelectedIcon: { fontSize: 28 },
    roomSelectedName: { fontSize: 16, fontWeight: '700', color: APP_COLORS.text },
    roomSelectedSub: { fontSize: 12, color: APP_COLORS.textMuted, marginTop: 2 },
    changeBtn: { fontSize: 13, color: APP_COLORS.primary, fontWeight: '600' },
    section: { backgroundColor: '#fff', borderRadius: 14, padding: 16, marginBottom: 14, elevation: 2 },
    totalSection: { borderWidth: 1.5, borderColor: APP_COLORS.primary },
    sectionTitle: { fontSize: 14, fontWeight: '700', color: APP_COLORS.text, marginBottom: 12, paddingLeft: 10, borderLeftWidth: 3, borderLeftColor: APP_COLORS.primary },
    meterRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    numField: { flex: 1 },
    numLabel: { fontSize: 12, color: APP_COLORS.textMuted, marginBottom: 4 },
    numInput: { borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 9, paddingHorizontal: 12, paddingVertical: 10, fontSize: 18, fontWeight: '700', textAlign: 'center', color: APP_COLORS.text, backgroundColor: '#FFFFFF' },
    numInputReadonly: { backgroundColor: '#F9FAFB', color: APP_COLORS.textMuted },
    arrow: { fontSize: 20, color: APP_COLORS.textMuted, marginTop: 18 },
    calcBox: { backgroundColor: '#EFF6FF', borderRadius: 8, padding: 10, marginTop: 8 },
    calcText: { fontSize: 13, color: APP_COLORS.text },
    calcAmt: { fontWeight: '700', color: APP_COLORS.primary },
    divider: { borderTopWidth: 1.5, borderColor: APP_COLORS.primary, marginVertical: 8 },
    saveBtn: { backgroundColor: APP_COLORS.primary, borderRadius: 12, paddingVertical: 16, alignItems: 'center' },
    saveBtnOff: { backgroundColor: APP_COLORS.gray },
    saveBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
    emptyHint: { alignItems: 'center', paddingTop: 40, gap: 10 },
    emptyHintText: { fontSize: 15, color: APP_COLORS.textMuted, textAlign: 'center' },
    modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
    modalBox: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingBottom: 34 },
    modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20, borderBottomWidth: 1, borderBottomColor: '#E5E7EB' },
    modalTitle: { fontSize: 17, fontWeight: '700', color: APP_COLORS.text },
    modalClose: { fontSize: 20, color: APP_COLORS.textMuted, padding: 4 },
    modalLoading: { alignItems: 'center', padding: 40, gap: 10 },
    modalEmptyText: { fontSize: 16, fontWeight: '600', color: APP_COLORS.text },
    roomOption: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, borderBottomWidth: 0.5, borderBottomColor: '#F3F4F6' },
    roomOptionNum: { fontSize: 15, fontWeight: '700', color: APP_COLORS.text },
    roomOptionSub: { fontSize: 12, color: APP_COLORS.textMuted, marginTop: 2 },
    rentedBadge: { backgroundColor: '#EFF6FF', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 },
    rentedBadgeText: { fontSize: 12, color: APP_COLORS.primary, fontWeight: '600' },
});
