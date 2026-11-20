// src/types/contract.types.ts

import { Timestamp } from 'firebase/firestore';

// ─── Enums / Union types ──────────────────────────────────
export type ContractStatus =
    | 'active'       // Đang hiệu lực
    | 'expired'      // Hết hạn (đến ngày kết thúc)
    | 'terminated'   // Chấm dứt trước hạn
    | 'pending';     // Chờ xác nhận / ký

export type IncidentType =
    | 'electrical'  // Sự cố điện
    | 'plumbing'    // Sự cố nước / ống
    | 'furniture'   // Hỏng đồ nội thất
    | 'security'    // An ninh, khóa cửa
    | 'internet'    // Mạng internet
    | 'other';      // Khác

export type IncidentSeverity = 'low' | 'medium' | 'high' | 'critical';

export type IncidentStatus =
    | 'pending'      // Mới báo, chưa xử lý
    | 'assigned'     // Đã phân công thợ
    | 'in_progress'  // Đang sửa
    | 'resolved'     // Đã xong
    | 'cancelled';   // Hủy báo cáo

export type MaintenanceStatus =
    | 'scheduled'   // Đã lên lịch
    | 'in_progress' // Đang thực hiện
    | 'done'        // Hoàn thành
    | 'cancelled';  // Hủy

// ─── Bảng 5: contracts ───────────────────────────────────
// Hợp đồng thuê phòng giữa chủ nhà và người thuê
export interface Contract {
    contractId: string;     // Document ID Firestore
    contractCode: string;     // Mã HĐ tự sinh: "HD2025-4731"
    roomId: string;     // FK → rooms.roomId
    tenantId: string;     // FK → tenants.tenantId (hoặc users.uid)
    buildingId: string;     // FK → buildings.buildingId
    ownerId: string;     // FK → users.uid (chủ nhà ký HĐ)

    // Thời hạn
    startDate: Timestamp | null;   // Ngày bắt đầu thuê
    endDate: Timestamp | null;   // Ngày kết thúc thuê

    // Tài chính
    monthlyRent: number;     // Giá thuê mỗi tháng (VNĐ)
    depositAmount: number;     // Tiền đặt cọc
    depositPaidDate: Timestamp | null;   // Ngày đã nộp cọc
    paymentDueDay: number;     // Ngày phải đóng tiền (1-28)

    // Đơn giá điện nước tại thời điểm ký
    // (lưu riêng để tính đúng ngay cả khi giá tổng thay đổi)
    electricPrice: number;     // Giá điện (₫/kWh)
    waterPrice: number;     // Giá nước (₫/m³)

    // Điều khoản
    terms: string;     // Nội dung điều khoản hợp đồng

    // Ảnh giấy tờ (URL từ Firebase Storage)
    cccdFrontUrl: string;     // Ảnh CCCD mặt trước người thuê
    cccdBackUrl: string;     // Ảnh CCCD mặt sau người thuê
    contractImageUrl: string;     // Ảnh bản HĐ giấy đã ký

    // Trạng thái
    status: ContractStatus;

    // Chấm dứt sớm (chỉ có giá trị khi status = 'terminated')
    terminationReason: string;
    terminationDate: Timestamp | null;

    // Gia hạn (trỏ về HĐ cũ nếu đây là HĐ gia hạn)
    renewedFromId: string | null;    // FK → contracts.contractId

    createdAt: Timestamp | null;
    updatedAt: Timestamp | null;
}

// ─── Form tạo hợp đồng mới ───────────────────────────────
export interface CreateContractPayload {
    roomId: string;
    buildingId: string;
    tenantId: string;
    ownerId: string;
    startDate: Date;
    endDate: Date;
    monthlyRent: number;
    depositAmount: number;
    paymentDueDay: number;
    electricPrice: number;
    waterPrice: number;
    terms: string;
    // URI ảnh cục bộ (sẽ upload lên Storage)
    cccdFrontUri: string;
    cccdBackUri: string;
    contractImageUri?: string;
}

// ─── Bảng 12: incidents ──────────────────────────────────
// Sự cố / báo hỏng từ người thuê
export interface Incident {
    incidentId: string;     // Document ID
    incidentCode: string;     // Mã sự cố: "SC2025-0042"
    roomId: string;     // FK → rooms.roomId
    buildingId: string;
    reportedBy: string;     // FK → users.uid (người báo)
    title: string;     // Tiêu đề ngắn: "Bóng đèn phòng ngủ hỏng"
    description: string;     // Mô tả chi tiết
    type: IncidentType;
    severity: IncidentSeverity;
    status: IncidentStatus;
    images: string[];   // URL ảnh minh chứng (Storage)
    resolvedAt: Timestamp | null;
    resolvedNote: string;     // Ghi chú sau khi sửa xong
    estimatedCost: number;     // Chi phí dự kiến (₫)
    actualCost: number;     // Chi phí thực tế sau khi sửa
    createdAt: Timestamp | null;
    updatedAt: Timestamp | null;
}

// ─── Form báo sự cố ──────────────────────────────────────
export interface ReportIncidentPayload {
    roomId: string;
    buildingId: string;
    title: string;
    description: string;
    type: IncidentType;
    severity: IncidentSeverity;
    // URI ảnh cục bộ từ camera
    imageUris: string[];
}

// ─── Bảng 13: maintenance ────────────────────────────────
// Lịch phân công bảo trì / sửa chữa
export interface Maintenance {
    maintId: string;   // Document ID
    incidentId: string;   // FK → incidents.incidentId
    roomId: string;
    buildingId: string;
    assignedTo: string;   // FK → users.uid (thợ / nhân viên)
    assignedBy: string;   // FK → users.uid (admin phân công)
    scheduledAt: Timestamp | null;  // Thời gian dự kiến
    startedAt: Timestamp | null;  // Thực tế bắt đầu
    completedAt: Timestamp | null;  // Thực tế hoàn thành
    estimatedDuration: number;   // Thời gian dự kiến (phút)
    actualDuration: number;   // Thời gian thực tế (phút)
    laborCost: number;   // Chi phí nhân công (₫)
    materialCost: number;   // Chi phí vật tư (₫)
    totalCost: number;   // Tổng = labor + material
    status: MaintenanceStatus;
    workReport: string;   // Báo cáo công việc đã làm
    afterImages: string[]; // Ảnh sau khi sửa xong
    rating: number;   // Đánh giá chất lượng sửa (1-5 sao)
    createdAt: Timestamp | null;
    updatedAt: Timestamp | null;
}

// ─── Bảng 14: notifications ──────────────────────────────
export type NotificationType =
    | 'invoice'    // Thông báo hóa đơn mới
    | 'payment'    // Xác nhận thanh toán
    | 'incident'   // Cập nhật sự cố
    | 'contract'   // Thông báo liên quan HĐ
    | 'system'     // Thông báo hệ thống
    | 'chat';      // Tin nhắn mới

export type NotificationPriority = 'low' | 'normal' | 'high';

export interface Notification {
    notiId: string;     // Document ID
    userId: string;     // FK → users.uid (người nhận)
    senderId: string;     // FK → users.uid (người gửi, '' nếu hệ thống)
    title: string;     // Tiêu đề thông báo
    body: string;     // Nội dung thông báo
    type: NotificationType;
    refId: string;     // ID tham chiếu (invoiceId, incidentId...)
    refType: string;     // Loại: 'invoice', 'incident'...
    isRead: boolean;
    readAt: Timestamp | null;
    deepLink: string;     // Deep link mở màn hình tương ứng
    imageUrl: string;     // Ảnh thumbnail (nếu có)
    priority: NotificationPriority;
    createdAt: Timestamp | null;
}

// ─── Bảng 15: ai_chat ────────────────────────────────────
export type AiRole = 'user' | 'assistant';

export interface AiChatMessage {
    chatId: string;    // Document ID
    sessionId: string;    // Nhóm các tin nhắn cùng phiên chat
    userId: string;    // FK → users.uid
    role: AiRole;
    content: string;    // Nội dung tin nhắn
    model: string;    // "claude-3-5-sonnet-20241022"
    inputTokens: number;    // Số token đầu vào
    outputTokens: number;    // Số token đầu ra
    totalTokens: number;
    responseTimeMs: number;    // Thời gian phản hồi (ms)
    isError: boolean;
    errorMessage: string;
    createdAt: Timestamp | null;
}

// ─── Bảng 16: chat_messages ──────────────────────────────
// Chat trực tiếp giữa tenant và chủ nhà
export type MediaType = 'image' | 'file' | 'none';

export interface ChatMessage {
    msgId: string;    // Document ID
    conversationId: string;    // Ghép từ 2 uid: "uid1_uid2" (sort A-Z)
    senderId: string;    // FK → users.uid
    receiverId: string;    // FK → users.uid
    senderName: string;    // Snapshot tên người gửi
    text: string;    // Nội dung văn bản
    mediaUrl: string;    // URL ảnh / file đính kèm
    mediaType: MediaType;
    isRead: boolean;
    readAt: Timestamp | null;
    isDeleted: boolean;   // Soft delete
    replyToMsgId: string | null;  // FK → chat_messages (trả lời tin nhắn)
    createdAt: Timestamp | null;
}