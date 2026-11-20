// src/screens/admin/contracts/ContractDetailScreen.tsx
// Xem chi tiết + chỉnh sửa + upload CCCD Cloudinary

import React, { useState, useEffect } from 'react';
import {
    View, Text, TextInput, TouchableOpacity, StyleSheet,
    ScrollView, Alert, ActivityIndicator, Image,
} from 'react-native';
import { doc, getDoc, updateDoc, serverTimestamp } from 'firebase/firestore';

import { db } from '../../../config/firebase';
import { COLLECTIONS, APP_COLORS, FONTS } from '../../../config/constants';
import { Contract } from '../../../types';
import { terminateContract } from '../../../services/contract.service';
import {
    pickSingleImage,
    takePhoto,
    uploadImageToCloudinary,
} from '../../../services/cloudinary.service';
import { format } from 'date-fns';

const STATUS_CFG: Record<string, { label: string; color: string; bg: string }> = {
    active: { label: 'Đang hiệu lực', color: '#16A34A', bg: '#F0FDF4' },
    expired: { label: 'Hết hạn', color: '#DC2626', bg: '#FEF2F2' },
    pending: { label: 'Chờ ký', color: '#D97706', bg: '#FFFBEB' },
    terminated: { label: 'Đã chấm dứt', color: '#6B7280', bg: '#F3F4F6' },
};

function fmtDate(ts: any): string {
    try {
        const d = ts?.toDate?.() ?? new Date(ts);
        return format(d, 'dd/MM/yyyy');
    } catch { return '---'; }
}

function toInputDate(ts: any): string {
    try {
        const d = ts?.toDate?.() ?? new Date(ts);
        return format(d, 'yyyy-MM-dd');
    } catch { return ''; }
}

// ── Component ô ảnh CCCD ─────────────────────────────────
function CccdBox({
    label, url, onPick, uploading,
}: {
    label: string; url: string; onPick: () => void; uploading: boolean;
}) {
    return (
        <View style={{ flex: 1 }}>
            <Text style={s.cccdLabel}>{label}</Text>
            <TouchableOpacity
                style={[s.cccdBox, url && s.cccdBoxFilled]}
                onPress={onPick}
                disabled={uploading}
                activeOpacity={0.8}
            >
                {uploading ? (
                    <View style={s.cccdEmpty}>
                        <ActivityIndicator color={APP_COLORS.primary} />
                        <Text style={s.cccdEmptyTxt}>Đang upload...</Text>
                    </View>
                ) : url ? (
                    <>
                        <Image source={{ uri: url }} style={s.cccdImg} resizeMode="cover" />
                        <View style={s.cccdOverlay}>
                            <Text style={s.cccdOverlayTxt}>📷 Nhấn để đổi</Text>
                        </View>
                    </>
                ) : (
                    <View style={s.cccdEmpty}>
                        <Text style={{ fontSize: 24 }}>📷</Text>
                        <Text style={s.cccdEmptyTitle}>{label}</Text>
                        <Text style={s.cccdEmptyTxt}>Nhấn để thêm ảnh</Text>
                    </View>
                )}
            </TouchableOpacity>
        </View>
    );
}

export default function ContractDetailScreen({ navigation, route }: any) {
    const { contractId } = route.params ?? {};

    const [contract, setContract] = useState<Contract | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isSaving, setIsSaving] = useState(false);
    const [isTerminating, setIsTerminating] = useState(false);
    const [editMode, setEditMode] = useState(false);

    // Các field có thể chỉnh sửa
    const [monthlyRent, setMonthlyRent] = useState('');
    const [depositAmount, setDepositAmount] = useState('');
    const [electricPrice, setElectricPrice] = useState('');
    const [waterPrice, setWaterPrice] = useState('');
    const [paymentDueDay, setPaymentDueDay] = useState('');
    const [endDate, setEndDate] = useState('');
    const [terms, setTerms] = useState('');

    // CCCD
    const [cccdFrontUrl, setCccdFrontUrl] = useState('');
    const [cccdBackUrl, setCccdBackUrl] = useState('');
    const [uploadingFront, setUploadingFront] = useState(false);
    const [uploadingBack, setUploadingBack] = useState(false);

    // Terminate
    const [showTerminate, setShowTerminate] = useState(false);
    const [terminateReason, setTerminateReason] = useState('');

    // ── Load hợp đồng ────────────────────────────────────
    useEffect(() => {
        if (!contractId) { setIsLoading(false); return; }
        getDoc(doc(db, COLLECTIONS.CONTRACTS, contractId))
            .then(snap => {
                if (snap.exists()) {
                    const data = { contractId: snap.id, ...snap.data() } as Contract;
                    setContract(data);
                    setMonthlyRent(String(data.monthlyRent ?? ''));
                    setDepositAmount(String(data.depositAmount ?? ''));
                    setElectricPrice(String(data.electricPrice ?? ''));
                    setWaterPrice(String(data.waterPrice ?? ''));
                    setPaymentDueDay(String(data.paymentDueDay ?? ''));
                    setEndDate(toInputDate(data.endDate));
                    setTerms(data.terms ?? '');
                    setCccdFrontUrl(data.cccdFrontUrl ?? '');
                    setCccdBackUrl(data.cccdBackUrl ?? '');
                }
                setIsLoading(false);
            })
            .catch(e => { console.error(e); setIsLoading(false); });
    }, [contractId]);

    // ── Pick & upload CCCD ────────────────────────────────
    const pickCccd = (side: 'front' | 'back') => {
        Alert.alert(
            side === 'front' ? 'CCCD mặt trước' : 'CCCD mặt sau',
            'Chọn nguồn ảnh',
            [
                {
                    text: 'Thư viện', onPress: async () => {
                        try {
                            const uri = await pickSingleImage();
                            if (uri) uploadCccd(side, uri);
                        } catch (e: any) { Alert.alert('Lỗi', e.message); }
                    }
                },
                {
                    text: 'Chụp ảnh', onPress: async () => {
                        try {
                            const uri = await takePhoto();
                            if (uri) uploadCccd(side, uri);
                        } catch (e: any) { Alert.alert('Lỗi', e.message); }
                    }
                },
                { text: 'Hủy', style: 'cancel' },
            ]
        );
    };

    const uploadCccd = async (side: 'front' | 'back', uri: string) => {
        if (side === 'front') setUploadingFront(true);
        else setUploadingBack(true);
        try {
            const url = await uploadImageToCloudinary(uri, 'khome/cccd');
            if (side === 'front') setCccdFrontUrl(url);
            else setCccdBackUrl(url);

            // Lưu URL vào Firestore ngay
            await updateDoc(doc(db, COLLECTIONS.CONTRACTS, contractId), {
                [side === 'front' ? 'cccdFrontUrl' : 'cccdBackUrl']: url,
                updatedAt: serverTimestamp(),
            });
            Alert.alert('✅', `Đã cập nhật ảnh CCCD ${side === 'front' ? 'mặt trước' : 'mặt sau'}`);
        } catch (e: any) {
            Alert.alert('❌ Lỗi upload', e.message);
        } finally {
            if (side === 'front') setUploadingFront(false);
            else setUploadingBack(false);
        }
    };

    // ── Lưu chỉnh sửa ────────────────────────────────────
    const handleSave = async () => {
        if (!contract) return;
        if (!monthlyRent || !depositAmount || !electricPrice || !waterPrice || !paymentDueDay || !endDate) {
            Alert.alert('Thiếu thông tin', 'Vui lòng điền đầy đủ các trường bắt buộc.');
            return;
        }
        setIsSaving(true);
        try {
            await updateDoc(doc(db, COLLECTIONS.CONTRACTS, contractId), {
                monthlyRent: Number(monthlyRent),
                depositAmount: Number(depositAmount),
                electricPrice: Number(electricPrice),
                waterPrice: Number(waterPrice),
                paymentDueDay: Number(paymentDueDay),
                endDate: new Date(endDate + 'T00:00:00') as any,
                terms,
                updatedAt: serverTimestamp(),
            });
            setEditMode(false);
            Alert.alert('✅ Đã cập nhật hợp đồng');
            // Reload
            const snap = await getDoc(doc(db, COLLECTIONS.CONTRACTS, contractId));
            if (snap.exists()) setContract({ contractId: snap.id, ...snap.data() } as Contract);
        } catch (e: any) {
            Alert.alert('❌ Lỗi', e.message);
        } finally {
            setIsSaving(false);
        }
    };

    // ── Hủy hợp đồng ─────────────────────────────────────
    const handleTerminate = async () => {
        if (!terminateReason.trim()) {
            Alert.alert('Vui lòng nhập lý do hủy hợp đồng');
            return;
        }
        setIsTerminating(true);
        try {
            await terminateContract(contractId, contract!.roomId, terminateReason.trim());
            setShowTerminate(false);
            Alert.alert('✅ Đã chấm dứt hợp đồng', '', [
                { text: 'OK', onPress: () => navigation.goBack() }
            ]);
        } catch (e: any) {
            Alert.alert('❌ Lỗi', e.message);
        } finally {
            setIsTerminating(false);
        }
    };

    if (isLoading) {
        return (
            <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
                <ActivityIndicator size="large" color={APP_COLORS.primary} />
            </View>
        );
    }

    if (!contract) {
        return (
            <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
                <Text style={{ color: APP_COLORS.textMuted }}>Không tìm thấy hợp đồng</Text>
            </View>
        );
    }

    const cfg = STATUS_CFG[contract.status] ?? STATUS_CFG.pending;
    const isActive = contract.status === 'active';

    const InfoRow = ({ label, value }: { label: string; value: string }) => (
        <View style={s.infoRow}>
            <Text style={s.infoLabel}>{label}</Text>
            <Text style={s.infoValue}>{value}</Text>
        </View>
    );

    const EditField = ({
        label, value, onChange, keyboard, multiline,
    }: {
        label: string; value: string; onChange: (v: string) => void;
        keyboard?: any; multiline?: boolean;
    }) => (
        <View style={s.fieldGroup}>
            <Text style={s.fieldLabel}>{label}</Text>
            <TextInput
                style={[s.input, multiline && s.textarea]}
                value={value}
                onChangeText={onChange}
                keyboardType={keyboard ?? 'default'}
                multiline={multiline}
                numberOfLines={multiline ? 4 : 1}
                textAlignVertical={multiline ? 'top' : 'center'}
                placeholderTextColor={APP_COLORS.textMuted}
            />
        </View>
    );

    return (
        <View style={{ flex: 1, backgroundColor: '#F4F6FB' }}>
            {/* Header */}
            <View style={s.header}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={{ width: 36 }}>
                    <Text style={s.backTxt}>←</Text>
                </TouchableOpacity>
                <Text style={s.headerTitle}>{contract.contractCode}</Text>
                {isActive && (
                    <TouchableOpacity
                        style={s.editToggleBtn}
                        onPress={() => setEditMode(e => !e)}
                    >
                        <Text style={s.editToggleTxt}>{editMode ? 'Hủy' : '✏️ Sửa'}</Text>
                    </TouchableOpacity>
                )}
                {!isActive && <View style={{ width: 60 }} />}
            </View>

            <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>

                {/* Badge trạng thái */}
                <View style={[s.statusBadge, { backgroundColor: cfg.bg }]}>
                    <Text style={[s.statusTxt, { color: cfg.color }]}>{cfg.label}</Text>
                </View>

                {/* ── THÔNG TIN CƠ BẢN ──────────────────── */}
                <View style={s.section}>
                    <Text style={s.sectionTitle}>📋 Thông tin hợp đồng</Text>
                    <InfoRow label="Mã HĐ" value={contract.contractCode} />
                    <InfoRow label="Phòng" value={`Phòng ${contract.roomNumber ?? contract.roomId?.slice(0, 8)}`} />
                    <InfoRow label="Người thuê" value={contract.tenantName ?? '---'} />
                    <InfoRow label="Ngày bắt đầu" value={fmtDate(contract.startDate)} />
                </View>

                {/* ── CHỈNH SỬA / XEM TÀI CHÍNH ────────── */}
                <View style={s.section}>
                    <Text style={s.sectionTitle}>💰 Tài chính & thời hạn</Text>
                    {editMode ? (
                        <>
                            <EditField label="Giá thuê/tháng (₫) *" value={monthlyRent} onChange={setMonthlyRent} keyboard="numeric" />
                            <EditField label="Tiền đặt cọc (₫) *" value={depositAmount} onChange={setDepositAmount} keyboard="numeric" />
                            <View style={s.row2}>
                                <View style={{ flex: 1 }}><EditField label="Giá điện (₫/kWh)" value={electricPrice} onChange={setElectricPrice} keyboard="numeric" /></View>
                                <View style={{ flex: 1 }}><EditField label="Giá nước (₫/m³)" value={waterPrice} onChange={setWaterPrice} keyboard="numeric" /></View>
                            </View>
                            <EditField label="Ngày đóng tiền (1-28)" value={paymentDueDay} onChange={setPaymentDueDay} keyboard="numeric" />
                            <EditField label="Ngày kết thúc (yyyy-MM-dd)" value={endDate} onChange={setEndDate} />
                        </>
                    ) : (
                        <>
                            <InfoRow label="Giá thuê" value={`${(contract.monthlyRent ?? 0).toLocaleString('vi-VN')}₫/tháng`} />
                            <InfoRow label="Đặt cọc" value={`${(contract.depositAmount ?? 0).toLocaleString('vi-VN')}₫`} />
                            <InfoRow label="Giá điện" value={`${(contract.electricPrice ?? 0).toLocaleString('vi-VN')}₫/kWh`} />
                            <InfoRow label="Giá nước" value={`${(contract.waterPrice ?? 0).toLocaleString('vi-VN')}₫/m³`} />
                            <InfoRow label="Ngày đóng TT" value={`Mùng ${contract.paymentDueDay} hàng tháng`} />
                            <InfoRow label="Ngày kết thúc" value={fmtDate(contract.endDate)} />
                        </>
                    )}
                </View>

                {/* ── ĐIỀU KHOẢN ──────────────────────────── */}
                <View style={s.section}>
                    <Text style={s.sectionTitle}>📜 Điều khoản</Text>
                    {editMode ? (
                        <EditField label="" value={terms} onChange={setTerms} multiline />
                    ) : (
                        <Text style={s.termsTxt}>{contract.terms || 'Chưa có điều khoản'}</Text>
                    )}
                </View>

                {/* ── ẢNH CCCD ────────────────────────────── */}
                <View style={s.section}>
                    <Text style={s.sectionTitle}>🪪 Ảnh CCCD</Text>
                    <Text style={s.cccdNote}>Nhấn vào ô ảnh để chụp hoặc chọn từ thư viện, tự động upload lên Cloudinary.</Text>
                    <View style={s.cccdRow}>
                        <CccdBox
                            label="Mặt trước"
                            url={cccdFrontUrl}
                            uploading={uploadingFront}
                            onPick={() => pickCccd('front')}
                        />
                        <CccdBox
                            label="Mặt sau"
                            url={cccdBackUrl}
                            uploading={uploadingBack}
                            onPick={() => pickCccd('back')}
                        />
                    </View>
                </View>

                {/* ── LÝ DO HỦY (nếu đã hủy) ──────────────── */}
                {contract.status === 'terminated' && contract.terminationReason ? (
                    <View style={s.terminatedBox}>
                        <Text style={s.sectionTitle}>Lý do chấm dứt:</Text>
                        <Text style={s.terminatedTxt}>{contract.terminationReason}</Text>
                    </View>
                ) : null}

                {/* ── NÚT LƯU ──────────────────────────────── */}
                {editMode && (
                    <TouchableOpacity
                        style={[s.saveBtn, isSaving && s.saveBtnOff]}
                        onPress={handleSave}
                        disabled={isSaving}
                    >
                        {isSaving
                            ? <ActivityIndicator color="#fff" />
                            : <Text style={s.saveBtnTxt}>💾 Cập nhật hợp đồng</Text>
                        }
                    </TouchableOpacity>
                )}

                {/* ── NÚT HỦY HĐ ───────────────────────────── */}
                {isActive && !editMode && (
                    <TouchableOpacity
                        style={s.terminateBtn}
                        onPress={() => { setTerminateReason(''); setShowTerminate(true); }}
                    >
                        <Text style={s.terminateBtnTxt}>🚫 Hủy hợp đồng này</Text>
                    </TouchableOpacity>
                )}

                <View style={{ height: 30 }} />
            </ScrollView>

            {/* ── MODAL HỦY HĐ ─────────────────────────────── */}
            {showTerminate && (
                <View style={s.terminateOverlay}>
                    <View style={s.terminateModal}>
                        <Text style={s.terminateTitle}>🚫 Hủy hợp đồng</Text>
                        <Text style={s.terminateInfo}>
                            {contract.contractCode} · Phòng {contract.roomNumber ?? '---'} · {contract.tenantName ?? '---'}
                        </Text>
                        <Text style={s.terminateWarn}>
                            ⚠️ Phòng sẽ về trạng thái "Còn trống". Không thể hoàn tác.
                        </Text>
                        <Text style={s.fieldLabel}>Lý do hủy *</Text>
                        <TextInput
                            style={[s.input, s.textarea, { marginBottom: 16 }]}
                            placeholder="Nhập lý do hủy hợp đồng..."
                            placeholderTextColor={APP_COLORS.textMuted}
                            value={terminateReason}
                            onChangeText={setTerminateReason}
                            multiline
                            numberOfLines={3}
                            textAlignVertical="top"
                            editable={!isTerminating}
                        />
                        <View style={s.terminateBtnRow}>
                            <TouchableOpacity
                                style={s.cancelBtn}
                                onPress={() => setShowTerminate(false)}
                                disabled={isTerminating}
                            >
                                <Text style={s.cancelTxt}>Không</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[s.confirmBtn, isTerminating && { opacity: 0.6 }]}
                                onPress={handleTerminate}
                                disabled={isTerminating}
                            >
                                {isTerminating
                                    ? <ActivityIndicator size="small" color="#fff" />
                                    : <Text style={s.confirmTxt}>Xác nhận hủy</Text>
                                }
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            )}
        </View>
    );
}

const s = StyleSheet.create({
    header: { backgroundColor: APP_COLORS.primary, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 56, paddingBottom: 16, gap: 8 },
    backTxt: { fontSize: 22, color: '#fff' },
    headerTitle: { flex: 1, fontSize: 17, fontFamily: FONTS.bold, color: '#fff' },
    editToggleBtn: { backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 6 },
    editToggleTxt: { color: '#fff', fontFamily: FONTS.semiBold, fontSize: 14 },

    scroll: { padding: 16, paddingBottom: 40 },

    statusBadge: { borderRadius: 10, paddingHorizontal: 14, paddingVertical: 8, alignSelf: 'flex-start', marginBottom: 14 },
    statusTxt: { fontSize: 14, fontFamily: FONTS.bold },

    section: { backgroundColor: '#fff', borderRadius: 14, padding: 16, marginBottom: 14, elevation: 2 },
    sectionTitle: { fontSize: 14, fontFamily: FONTS.bold, color: APP_COLORS.text, marginBottom: 12, borderLeftWidth: 3, borderLeftColor: APP_COLORS.primary, paddingLeft: 10 },

    infoRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 9, borderBottomWidth: 0.5, borderBottomColor: '#F3F4F6' },
    infoLabel: { fontSize: 13, color: APP_COLORS.textMuted },
    infoValue: { fontSize: 13, fontFamily: FONTS.semiBold, color: APP_COLORS.text, textAlign: 'right', flex: 1, marginLeft: 12 },

    row2: { flexDirection: 'row', gap: 12 },
    fieldGroup: { marginBottom: 12 },
    fieldLabel: { fontSize: 12, fontFamily: FONTS.semiBold, color: APP_COLORS.text, marginBottom: 5 },
    input: { borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 9, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, color: APP_COLORS.text, backgroundColor: '#FAFAFA' },
    textarea: { height: 90, textAlignVertical: 'top' },

    termsTxt: { fontSize: 13, color: APP_COLORS.text, lineHeight: 20 },

    // CCCD
    cccdNote: { fontSize: 12, color: APP_COLORS.textMuted, marginBottom: 10, lineHeight: 18 },
    cccdRow: { flexDirection: 'row', gap: 12 },
    cccdLabel: { fontSize: 12, fontFamily: FONTS.semiBold, color: APP_COLORS.text, marginBottom: 6, textAlign: 'center' },
    cccdBox: { height: 120, borderRadius: 10, borderWidth: 1.5, borderColor: '#E5E7EB', borderStyle: 'dashed', overflow: 'hidden', backgroundColor: '#F9FAFB' },
    cccdBoxFilled: { borderStyle: 'solid', borderColor: '#16A34A' },
    cccdImg: { width: '100%', height: '100%' },
    cccdOverlay: { position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: 'rgba(0,0,0,0.4)', padding: 5, alignItems: 'center' },
    cccdOverlayTxt: { color: '#fff', fontSize: 11, fontFamily: FONTS.medium },
    cccdEmpty: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 4 },
    cccdEmptyTitle: { fontSize: 12, fontFamily: FONTS.semiBold, color: APP_COLORS.primary, textAlign: 'center' },
    cccdEmptyTxt: { fontSize: 10, color: APP_COLORS.textMuted },

    terminatedBox: { backgroundColor: '#FEF2F2', borderRadius: 12, padding: 14, marginBottom: 14, borderWidth: 1, borderColor: '#FECACA' },
    terminatedTxt: { fontSize: 13, color: '#991B1B', lineHeight: 20 },

    saveBtn: { backgroundColor: APP_COLORS.primary, borderRadius: 12, paddingVertical: 16, alignItems: 'center', marginBottom: 12 },
    saveBtnOff: { backgroundColor: APP_COLORS.gray },
    saveBtnTxt: { color: '#fff', fontSize: 16, fontFamily: FONTS.bold },

    terminateBtn: { backgroundColor: '#FEF2F2', borderRadius: 12, paddingVertical: 14, alignItems: 'center', borderWidth: 1, borderColor: '#FECACA' },
    terminateBtnTxt: { color: '#DC2626', fontFamily: FONTS.bold, fontSize: 15 },

    // Modal hủy
    terminateOverlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 20 },
    terminateModal: { backgroundColor: '#fff', borderRadius: 16, padding: 24 },
    terminateTitle: { fontSize: 18, fontFamily: FONTS.bold, color: APP_COLORS.text, marginBottom: 10 },
    terminateInfo: { fontSize: 13, color: APP_COLORS.text, marginBottom: 10, lineHeight: 20 },
    terminateWarn: { backgroundColor: '#FEF2F2', borderRadius: 8, padding: 10, marginBottom: 14, fontSize: 12, color: '#991B1B', lineHeight: 18 },
    terminateBtnRow: { flexDirection: 'row', gap: 12 },
    cancelBtn: { flex: 1, borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
    cancelTxt: { fontSize: 14, color: APP_COLORS.textMuted, fontFamily: FONTS.semiBold },
    confirmBtn: { flex: 1, backgroundColor: '#DC2626', borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
    confirmTxt: { fontSize: 14, color: '#fff', fontFamily: FONTS.bold },
});
