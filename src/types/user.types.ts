// src/types/user.types.ts

import { Timestamp } from 'firebase/firestore';

// ─── Phân quyền người dùng ────────────────────────────────
export type UserRole = 'admin' | 'owner' | 'tenant';
export type UserStatus = 'active' | 'inactive' | 'blocked';
export type UserGender = 'male' | 'female' | 'other';

// ─── Bảng 1: users ───────────────────────────────────────
// Lưu thông tin tài khoản người dùng hệ thống
export interface User {
    uid: string;        // Firebase Auth UID (document ID)
    email: string;        // Email đăng nhập
    displayName: string;        // Họ và tên đầy đủ
    phone: string;        // Số điện thoại
    avatarUrl: string;        // URL ảnh đại diện (Firebase Storage)
    role: UserRole;      // Phân quyền: admin | owner | tenant
    status: UserStatus;    // Trạng thái tài khoản
    address: string;        // Địa chỉ thường trú
    dateOfBirth: Timestamp | null;
    gender: UserGender;
    buildingId?: string;       // FK → buildings (chỉ có với admin/owner)
    fcmToken: string;        // Token push notification (Expo/FCM)
    lastLoginAt: Timestamp | null;
    createdAt: Timestamp | null;
    updatedAt: Timestamp | null;
}

// ─── Dùng khi đăng ký tài khoản mới ─────────────────────
export interface RegisterPayload {
    email: string;
    password: string;
    displayName: string;
    phone: string;
    role?: UserRole;   // Mặc định 'tenant' nếu không truyền
}

// ─── Dùng khi đăng nhập ──────────────────────────────────
export interface LoginPayload {
    email: string;
    password: string;
}

// ─── Dùng khi cập nhật hồ sơ ─────────────────────────────
export interface UpdateProfilePayload {
    displayName?: string;
    phone?: string;
    address?: string;
    dateOfBirth?: Date;
    gender?: UserGender;
    avatarUrl?: string;
}

// ─── Auth state trong Redux ───────────────────────────────
export interface AuthState {
    user: User | null;
    isAuthenticated: boolean;
    isLoading: boolean;
    error: string | null;
}

// ─── Bảng 4: tenants ─────────────────────────────────────
// Thông tin chi tiết người đang thuê phòng
// (tách riêng khỏi users để lưu thêm thông tin pháp lý)
export type TenantStatus = 'active' | 'moved_out' | 'suspended';

export interface Tenant {
    tenantId: string;      // Document ID Firestore
    userId: string;      // FK → users.uid
    roomId: string;      // FK → rooms.roomId
    buildingId: string;      // FK → buildings.buildingId
    fullName: string;      // Họ tên (copy từ users để tránh join)
    cccdNumber: string;      // Số CCCD / CMND
    cccdFrontUrl: string;      // URL ảnh CCCD mặt trước (Storage)
    cccdBackUrl: string;      // URL ảnh CCCD mặt sau (Storage)
    cccdIssuedDate: Timestamp | null;  // Ngày cấp CCCD
    cccdIssuedPlace: string;      // Nơi cấp CCCD
    permanentAddress: string;      // Địa chỉ thường trú (trong HK)
    temporaryAddress: string;      // Địa chỉ tạm trú (nơi đang ở)
    occupation: string;      // Nghề nghiệp
    workplace: string;      // Nơi làm việc / học
    vehicleType: string;      // Loại phương tiện (xe máy, ô tô...)
    vehiclePlate: string;      // Biển số xe
    emergencyContact: string;      // Tên người liên hệ khẩn cấp
    emergencyPhone: string;      // SĐT người liên hệ khẩn cấp
    moveInDate: Timestamp | null;
    moveOutDate: Timestamp | null;
    status: TenantStatus;
    note: string;      // Ghi chú thêm của chủ nhà
    createdAt: Timestamp | null;
    updatedAt: Timestamp | null;
}

// ─── Form tạo tenant mới ─────────────────────────────────
export interface CreateTenantPayload {
    userId: string;
    roomId: string;
    buildingId: string;
    fullName: string;
    cccdNumber: string;
    cccdIssuedDate: Date;
    cccdIssuedPlace: string;
    permanentAddress: string;
    temporaryAddress: string;
    occupation: string;
    workplace: string;
    vehicleType: string;
    vehiclePlate: string;
    emergencyContact: string;
    emergencyPhone: string;
    moveInDate: Date;
    note: string;
    // URI ảnh cục bộ (sẽ upload lên Storage)
    cccdFrontUri: string;
    cccdBackUri: string;
}