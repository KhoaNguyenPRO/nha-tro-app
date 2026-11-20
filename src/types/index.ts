import { Timestamp } from 'firebase/firestore';

// src/types/index.ts
// Import từ đây thay vì từng file riêng lẻ
// VD: import { User, Room, Invoice } from '../types';

export * from './user.types';
export * from './room.types';
export * from './contract.types';
export * from './invoice.types';

// ==========================================
// BẢNG 1: users — Người dùng hệ thống
// ==========================================
export interface User {
    uid: string;
    email: string;
    displayName: string;
    phone: string;
    avatarUrl: string;
    role: 'admin' | 'owner' | 'tenant';
    status: 'active' | 'inactive' | 'blocked';
    address: string;
    dateOfBirth: Timestamp;
    gender: 'male' | 'female' | 'other';
    buildingId?: string;
    fcmToken: string;
    lastLoginAt: Timestamp;
    createdAt: Timestamp;
    updatedAt: Timestamp;
}

// ==========================================
// BẢNG 2: buildings
// ==========================================
export interface Building {
    buildingId: string;
    name: string;
    address: string;
    ward: string;
    district: string;
    province: string;
    ownerId: string;
    totalFloors: number;
    totalRooms: number;
    description: string;
    latitude: number;
    longitude: number;
    coverImageUrl: string;
    status: 'active' | 'inactive';
    createdAt: Timestamp;
    updatedAt: Timestamp;
}

// ==========================================
// BẢNG 3: rooms
// ==========================================
export interface Room {
    roomId: string;
    buildingId: string;
    roomNumber: string;
    floor: number;
    area: number;
    maxTenants: number;
    currentTenants: number;
    monthlyRent: number;
    depositAmount: number;
    status: 'available' | 'rented' | 'maintenance' | 'reserved';
    roomType: 'single' | 'double' | 'studio' | 'apartment';
    images: string[];
    description: string;
    direction: 'north' | 'south' | 'east' | 'west';
    electricMeterCode: string;
    waterMeterCode: string;
    currentElectricReading: number;
    currentWaterReading: number;
    createdAt: Timestamp;
    updatedAt: Timestamp;
}

// ==========================================
// BẢNG 4: tenants
// ==========================================
export interface Tenant {
    phone: any;
    tenantId: string;
    userId: string;
    roomId: string;
    buildingId: string;
    fullName: string;
    cccdNumber: string;
    cccdFrontUrl: string;
    cccdBackUrl: string;
    cccdIssuedDate: Timestamp;
    cccdIssuedPlace: string;
    permanentAddress: string;
    temporaryAddress: string;
    occupation: string;
    workplace: string;
    vehicleType: string;
    vehiclePlate: string;
    emergencyContact: string;
    emergencyPhone: string;
    moveInDate: Timestamp;
    moveOutDate: Timestamp | null;
    status: 'active' | 'moved_out' | 'suspended';
    note: string;
    createdAt: Timestamp;
    updatedAt: Timestamp;
}

// ==========================================
// BẢNG 5: contracts
// ==========================================
export interface Contract {
    tenantName: string;
    roomNumber: string;
    contractId: string;
    contractCode: string;
    roomId: string;
    tenantId: string;
    buildingId: string;
    ownerId: string;
    startDate: Timestamp;
    endDate: Timestamp;
    monthlyRent: number;
    depositAmount: number;
    depositPaidDate: Timestamp;
    paymentDueDay: number;
    electricPrice: number;
    waterPrice: number;
    terms: string;
    cccdFrontUrl: string;
    cccdBackUrl: string;
    contractImageUrl: string;
    status: 'active' | 'expired' | 'terminated' | 'pending';
    terminationReason: string;
    terminationDate: Timestamp | null;
    renewedFromId: string | null;
    createdAt: Timestamp;
    updatedAt: Timestamp;
}

// ==========================================
// BẢNG 6: services
// ==========================================
export interface Service {
    serviceId: string;
    name: string;
    type: 'utility' | 'fixed' | 'usage';
    unit: string;
    unitPrice: number;
    description: string;
    icon: string;
    isDefault: boolean;
    isActive: boolean;
    vatPercent: number;
    buildingId: string;
    createdBy: string;
    createdAt: Timestamp;
    updatedAt: Timestamp;
}

// ==========================================
// BẢNG 7: room_services
// ==========================================
export interface RoomService {
    rsId: string;
    roomId: string;
    serviceId: string;
    buildingId: string;
    startDate: Timestamp;
    endDate: Timestamp | null;
    customPrice: number | null;
    isActive: boolean;
    addedBy: string;
    note: string;
    createdAt: Timestamp;
}

// ==========================================
// BẢNG 8: utility_readings
// ==========================================
export interface UtilityReading {
    readingId: string;
    roomId: string;
    buildingId: string;
    month: string;
    electricStart: number;
    electricEnd: number;
    electricUsage: number;
    waterStart: number;
    waterEnd: number;
    waterUsage: number;
    readingDate: Timestamp;
    recordedBy: string;
    images: string[];
    note: string;
    createdAt: Timestamp;
}

// ==========================================
// BẢNG 9: invoices
// ==========================================
export interface Invoice {
    roomNumber: string;
    invoiceId: string;
    invoiceCode: string;
    roomId: string;
    tenantId: string;
    contractId: string;
    buildingId: string;
    month: string;
    rentAmount: number;
    electricAmount: number;
    waterAmount: number;
    serviceAmount: number;
    discountAmount: number;
    penaltyAmount: number;
    totalAmount: number;
    paidAmount: number;
    remainingAmount: number;
    dueDate: Timestamp;
    status: 'unpaid' | 'partial' | 'paid' | 'overdue' | 'cancelled';
    note: string;
    generatedBy: string;
    createdAt: Timestamp;
    updatedAt: Timestamp;
}

// ==========================================
// BẢNG 10: invoice_details
// ==========================================
export interface InvoiceDetail {
    detailId: string;
    invoiceId: string;
    serviceId: string;
    serviceName: string;
    unit: string;
    quantity: number;
    unitPrice: number;
    totalPrice: number;
    description: string;
    createdAt: Timestamp;
}

// ==========================================
// BẢNG 11: payments
// ==========================================
export interface Payment {
    paymentId: string;
    invoiceId: string;
    tenantId: string;
    roomId: string;
    buildingId: string;
    amount: number;
    method: 'momo' | 'cash' | 'bank_transfer' | 'zalo_pay';
    momoOrderId: string;
    momoTransactionId: string;
    momoMessage: string;
    momoSignature: string;
    bankRef: string;
    status: 'pending' | 'success' | 'failed' | 'refunded';
    paidAt: Timestamp;
    confirmedBy: string;
    receiptUrl: string;
    note: string;
    createdAt: Timestamp;
}

// ==========================================
// BẢNG 12: incidents
// ==========================================
export interface Incident {
    incidentId: string;
    incidentCode: string;
    roomId: string;
    buildingId: string;
    reportedBy: string;
    title: string;
    description: string;
    type: 'electrical' | 'plumbing' | 'furniture' | 'security' | 'other';
    severity: 'low' | 'medium' | 'high' | 'critical';
    status: 'pending' | 'assigned' | 'in_progress' | 'resolved' | 'cancelled';
    images: string[];
    resolvedAt: Timestamp | null;
    resolvedNote: string;
    estimatedCost: number;
    actualCost: number;
    createdAt: Timestamp;
    updatedAt: Timestamp;
}

// ==========================================
// BẢNG 13: maintenance
// ==========================================
export interface Maintenance {
    maintId: string;
    incidentId: string;
    roomId: string;
    buildingId: string;
    assignedTo: string;
    assignedBy: string;
    scheduledAt: Timestamp;
    startedAt: Timestamp | null;
    completedAt: Timestamp | null;
    estimatedDuration: number;
    actualDuration: number;
    laborCost: number;
    materialCost: number;
    totalCost: number;
    status: 'scheduled' | 'in_progress' | 'done' | 'cancelled';
    workReport: string;
    afterImages: string[];
    rating: number;
    createdAt: Timestamp;
    updatedAt: Timestamp;
}

// ==========================================
// BẢNG 14: notifications — ✅ Thêm 'service'
// ==========================================
export type NotificationType =
    | 'invoice'
    | 'payment'
    | 'incident'
    | 'contract'
    | 'service'
    | 'system'
    | 'chat';

export interface Notification {
    notiId: string;
    userId: string;
    senderId: string;
    title: string;
    body: string;
    type: NotificationType;
    refId: string;
    refType: string;
    isRead: boolean;
    readAt: Timestamp | null;
    deepLink: string;
    imageUrl: string;
    priority: 'low' | 'normal' | 'high';
    createdAt: Timestamp;
}

// ==========================================
// BẢNG 15: ai_chat
// ==========================================
export interface AiChatMessage {
    chatId: string;
    sessionId: string;
    userId: string;
    role: 'user' | 'assistant';
    content: string;
    model: string;
    inputTokens: number;
    outputTokens: number;
    totalTokens: number;
    responseTimeMs: number;
    isError: boolean;
    errorMessage: string;
    createdAt: Timestamp;
}

// ==========================================
// BẢNG 16: chat_messages
// ==========================================
export interface ChatMessage {
    msgId: string;
    conversationId: string;
    senderId: string;
    receiverId: string;
    senderName: string;
    text: string;
    mediaUrl: string;
    mediaType: 'image' | 'file' | 'none';
    isRead: boolean;
    readAt: Timestamp | null;
    isDeleted: boolean;
    replyToMsgId: string | null;
    createdAt: Timestamp;
}

// ==========================================
// BẢNG 17: room_amenities
// ==========================================
export interface RoomAmenity {
    amenityId: string;
    roomId: string;
    buildingId: string;
    name: string;
    icon: string;
    brand: string;
    model: string;
    serialNumber: string;
    condition: 'new' | 'good' | 'fair' | 'poor';
    quantity: number;
    purchaseDate: Timestamp;
    warrantyExpiry: Timestamp;
    note: string;
    createdAt: Timestamp;
    updatedAt: Timestamp;
}

// ==========================================
// BẢNG 18: feedback
// ==========================================
export interface Feedback {
    feedbackId: string;
    userId: string;
    roomId: string;
    buildingId: string;
    tenantId: string;
    rating: number;
    cleanlinessRating: number;
    serviceRating: number;
    managementRating: number;
    comment: string;
    images: string[];
    isAnonymous: boolean;
    isApproved: boolean;
    approvedBy: string;
    createdAt: Timestamp;
}

// ==========================================
// BẢNG 19: reports
// ==========================================
export interface Report {
    reportId: string;
    buildingId: string;
    type: 'monthly' | 'quarterly' | 'yearly' | 'custom';
    period: string;
    totalRevenue: number;
    totalExpense: number;
    netIncome: number;
    totalRooms: number;
    occupiedRooms: number;
    vacantRooms: number;
    occupancyRate: number;
    totalTenants: number;
    newContracts: number;
    terminatedContracts: number;
    totalInvoices: number;
    paidInvoices: number;
    overdueInvoices: number;
    totalIncidents: number;
    resolvedIncidents: number;
    chartData: Record<string, number[]>;
    generatedBy: string;
    generatedAt: Timestamp;
}

// ==========================================
// BẢNG 20: momo_transactions
// ==========================================
export interface MomoTransaction {
    txnId: string;
    paymentId: string;
    invoiceId: string;
    tenantId: string;
    partnerCode: string;
    orderId: string;
    requestId: string;
    amount: number;
    orderInfo: string;
    redirectUrl: string;
    ipnUrl: string;
    requestType: 'payWithMethod' | 'captureWallet';
    payUrl: string;
    deeplink: string;
    qrCodeUrl: string;
    signature: string;
    resultCode: number;
    message: string;
    transId: string;
    status: 'created' | 'pending' | 'success' | 'failed' | 'cancelled';
    expireTime: Timestamp;
    rawRequest: string;
    rawResponse: string;
    createdAt: Timestamp;
    updatedAt: Timestamp;
}