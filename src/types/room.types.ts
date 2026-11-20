// src/types/room.types.ts

import { Timestamp } from 'firebase/firestore';

// ─── Enums / Union types ──────────────────────────────────
export type RoomStatus = 'available' | 'rented' | 'maintenance' | 'reserved';
export type RoomType = 'single' | 'double' | 'studio' | 'apartment';
export type RoomDirection = 'north' | 'south' | 'east' | 'west';

export type ServiceType = 'utility' | 'fixed' | 'usage';
// utility = theo chỉ số (điện kWh, nước m³)
// fixed   = phí cố định mỗi tháng (internet, rác)
// usage   = theo số lượt dùng (giữ xe)

export type AmenityCondition = 'new' | 'good' | 'fair' | 'poor';

// ─── Bảng 2: buildings ───────────────────────────────────
// Thông tin tòa nhà / khu nhà trọ
export interface Building {
    buildingId: string;      // Document ID
    name: string;      // Tên tòa nhà / khu trọ
    address: string;      // Số nhà, đường
    ward: string;      // Phường / xã
    district: string;      // Quận / huyện
    province: string;      // Tỉnh / thành phố
    ownerId: string;      // FK → users.uid (chủ sở hữu)
    totalFloors: number;      // Tổng số tầng
    totalRooms: number;      // Tổng số phòng
    description: string;      // Mô tả khu trọ
    latitude: number;      // Tọa độ GPS
    longitude: number;
    coverImageUrl: string;     // Ảnh bìa khu trọ
    status: 'active' | 'inactive';
    createdAt: Timestamp | null;
    updatedAt: Timestamp | null;
}

// ─── Bảng 3: rooms ───────────────────────────────────────
// Thông tin chi tiết từng phòng trọ
export interface Room {
    roomId: string;    // Document ID Firestore
    buildingId: string;    // FK → buildings.buildingId
    roomNumber: string;    // Số phòng: "101", "A02", "P301"
    floor: number;    // Số tầng
    area: number;    // Diện tích (m²)
    maxTenants: number;    // Số người tối đa được ở
    currentTenants: number;    // Số người đang ở thực tế
    monthlyRent: number;    // Giá thuê mỗi tháng (VNĐ)
    depositAmount: number;    // Tiền đặt cọc (VNĐ)
    status: RoomStatus;
    roomType: RoomType;
    images: string[];  // Mảng URL ảnh (tối đa 3, từ Storage)
    description: string;    // Mô tả thêm về phòng
    direction: RoomDirection;  // Hướng phòng
    electricMeterCode: string;    // Mã đồng hồ điện
    waterMeterCode: string;    // Mã đồng hồ nước
    currentElectricReading: number;    // Chỉ số điện hiện tại (kWh)
    currentWaterReading: number;    // Chỉ số nước hiện tại (m³)
    createdAt: Timestamp | null;
    updatedAt: Timestamp | null;
}

// ─── Form tạo / sửa phòng ────────────────────────────────
export interface RoomFormPayload {
    buildingId: string;
    roomNumber: string;
    floor: number;
    area: number;
    maxTenants: number;
    monthlyRent: number;
    depositAmount: number;
    roomType: RoomType;
    direction: RoomDirection;
    electricMeterCode: string;
    waterMeterCode: string;
    description: string;
    // URI ảnh cục bộ từ image picker (sẽ upload lên Storage)
    imageUris: string[];
}

// ─── Bảng 6: services ────────────────────────────────────
// Danh mục các dịch vụ tính phí (điện, nước, internet...)
export interface Service {
    serviceId: string;       // Document ID
    name: string;       // Tên dịch vụ: "Tiền điện", "Internet"
    type: ServiceType;
    unit: string;       // Đơn vị: "kWh", "m³", "tháng", "xe/tháng"
    unitPrice: number;       // Đơn giá (VNĐ)
    description: string;       // Mô tả thêm
    icon: string;       // Emoji icon hiển thị: "⚡", "💧"
    isDefault: boolean;      // true = tự áp dụng cho mọi phòng mới
    isActive: boolean;      // false = tạm ẩn khỏi danh sách
    vatPercent: number;       // % VAT (thường = 0)
    buildingId: string;       // FK → buildings (dịch vụ riêng từng tòa)
    createdBy: string;       // FK → users.uid
    createdAt: Timestamp | null;
    updatedAt: Timestamp | null;
}

// ─── Bảng 7: room_services ───────────────────────────────
// Dịch vụ được kích hoạt cho từng phòng cụ thể
export interface RoomService {
    rsId: string;       // Document ID
    roomId: string;       // FK → rooms.roomId
    serviceId: string;       // FK → services.serviceId
    buildingId: string;
    startDate: Timestamp | null;   // Ngày bắt đầu áp dụng
    endDate: Timestamp | null;   // Ngày kết thúc (null = còn hiệu lực)
    customPrice: number | null;      // Giá riêng cho phòng này (null = dùng giá mặc định)
    isActive: boolean;
    addedBy: string;       // FK → users.uid (người gán dịch vụ)
    note: string;
    createdAt: Timestamp | null;
}

// ─── Bảng 8: utility_readings ────────────────────────────
// Chỉ số đồng hồ điện & nước mỗi tháng
export interface UtilityReading {
    readingId: string;    // Document ID
    roomId: string;    // FK → rooms.roomId
    buildingId: string;
    month: string;    // Format: "2025-06" (YYYY-MM)
    electricStart: number;    // Chỉ số điện đầu tháng (kWh)
    electricEnd: number;    // Chỉ số điện cuối tháng (kWh)
    electricUsage: number;    // Tiêu thụ = end - start
    waterStart: number;    // Chỉ số nước đầu tháng (m³)
    waterEnd: number;    // Chỉ số nước cuối tháng (m³)
    waterUsage: number;    // Tiêu thụ = end - start
    readingDate: Timestamp | null;   // Ngày ghi chỉ số
    recordedBy: string;    // FK → users.uid (người ghi)
    images: string[];  // Ảnh chụp đồng hồ làm bằng chứng
    note: string;
    createdAt: Timestamp | null;
}

// ─── Bảng 17: room_amenities ─────────────────────────────
// Danh sách tài sản / tiện nghi trong phòng
export interface RoomAmenity {
    amenityId: string;    // Document ID
    roomId: string;    // FK → rooms.roomId
    buildingId: string;
    name: string;    // "Điều hòa", "Tủ lạnh", "Máy nóng lạnh"
    icon: string;    // Emoji: "❄️", "🧊"
    brand: string;    // Nhãn hiệu: "Daikin", "Samsung"
    model: string;    // Model: "FTF25UV1"
    serialNumber: string;    // Số serial (để bảo hành)
    condition: AmenityCondition;
    quantity: number;
    purchaseDate: Timestamp | null;
    warrantyExpiry: Timestamp | null;  // Hạn bảo hành
    note: string;
    createdAt: Timestamp | null;
    updatedAt: Timestamp | null;
}

// ─── Bảng 18: feedback ───────────────────────────────────
// Đánh giá của người thuê về phòng / dịch vụ
export interface Feedback {
    feedbackId: string;   // Document ID
    userId: string;   // FK → users.uid (người đánh giá)
    roomId: string;   // FK → rooms.roomId
    buildingId: string;
    tenantId: string;   // FK → tenants.tenantId
    rating: number;   // Tổng: 1-5 sao
    cleanlinessRating: number;   // Sạch sẽ: 1-5
    serviceRating: number;   // Dịch vụ: 1-5
    managementRating: number;   // Quản lý: 1-5
    comment: string;   // Nhận xét bằng chữ
    images: string[]; // Ảnh minh chứng
    isAnonymous: boolean;  // Ẩn danh hay không
    isApproved: boolean;  // Admin duyệt trước khi hiện
    approvedBy: string;   // FK → users.uid
    createdAt: Timestamp | null;
}

// ─── Redux state cho rooms ────────────────────────────────
export interface RoomState {
    rooms: Room[];
    selectedRoom: Room | null;
    isLoading: boolean;
    filter: 'all' | RoomStatus;
    searchQuery: string;
}