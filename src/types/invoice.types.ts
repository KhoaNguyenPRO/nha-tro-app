// src/types/invoice.types.ts

import { Timestamp } from 'firebase/firestore';

// ─── Enums / Union types ──────────────────────────────────
export type InvoiceStatus =
    | 'unpaid'     // Chưa thanh toán
    | 'partial'    // Thanh toán một phần
    | 'paid'       // Đã thanh toán đủ
    | 'overdue'    // Quá hạn chưa trả
    | 'cancelled'; // Đã hủy

export type PaymentMethod =
    | 'momo'           // Ví MoMo
    | 'cash'           // Tiền mặt
    | 'bank_transfer'  // Chuyển khoản ngân hàng
    | 'zalo_pay';      // Ví ZaloPay

export type PaymentStatus =
    | 'pending'   // Đang chờ xử lý
    | 'success'   // Thanh toán thành công
    | 'failed'    // Thất bại
    | 'refunded'; // Đã hoàn tiền

export type MomoRequestType =
    | 'payWithMethod'  // Thanh toán qua ví MoMo
    | 'captureWallet'; // Liên kết và thanh toán

export type MomoTxnStatus =
    | 'created'    // Vừa tạo, chưa mở app MoMo
    | 'pending'    // Đã mở MoMo, đang chờ xác nhận
    | 'success'    // MoMo xác nhận thành công
    | 'failed'     // MoMo báo thất bại
    | 'cancelled'; // User hủy trong app MoMo

export type ReportType = 'monthly' | 'quarterly' | 'yearly' | 'custom';

// ─── Bảng 9: invoices ────────────────────────────────────
// Hóa đơn tháng của từng phòng
export interface Invoice {
    invoiceId: string;    // Document ID Firestore
    invoiceCode: string;    // Mã HĐ: "HD-101-202506"
    roomId: string;    // FK → rooms.roomId
    tenantId: string;    // FK → tenants.tenantId
    contractId: string;    // FK → contracts.contractId
    buildingId: string;    // FK → buildings.buildingId
    month: string;    // "2025-06" (YYYY-MM)

    // Các khoản tiền (VNĐ)
    rentAmount: number;    // Tiền thuê phòng
    electricAmount: number;    // Tiền điện
    waterAmount: number;    // Tiền nước
    serviceAmount: number;    // Tổng dịch vụ khác (internet, rác...)
    discountAmount: number;    // Giảm giá (nếu có)
    penaltyAmount: number;    // Phụ phí trả trễ

    // Tổng hợp
    totalAmount: number;   // Tổng = rent + electric + water + service - discount + penalty
    paidAmount: number;   // Đã thanh toán
    remainingAmount: number;   // Còn lại = total - paid

    // Hạn & trạng thái
    dueDate: Timestamp | null;  // Hạn chót thanh toán
    status: InvoiceStatus;

    note: string;   // Ghi chú của admin
    generatedBy: string;   // FK → users.uid (admin tạo HĐ)
    createdAt: Timestamp | null;
    updatedAt: Timestamp | null;
}

// ─── Bảng 10: invoice_details ────────────────────────────
// Chi tiết từng dòng trong hóa đơn
// VD: "Tiền điện: 150 kWh × 3.500₫ = 525.000₫"
export interface InvoiceDetail {
    detailId: string;   // Document ID
    invoiceId: string;   // FK → invoices.invoiceId
    serviceId: string;   // FK → services.serviceId (hoặc 'rent', 'electric', 'water')
    serviceName: string;   // Snapshot tên (tránh join): "Tiền điện"
    unit: string;   // "kWh", "m³", "tháng"
    quantity: number;   // Số lượng sử dụng
    unitPrice: number;   // Đơn giá tại thời điểm xuất HĐ
    totalPrice: number;   // = quantity × unitPrice
    description: string;   // Mô tả chi tiết: "150 → 300 kWh × 3.500₫"
    createdAt: Timestamp | null;
}

// ─── Bảng 11: payments ───────────────────────────────────
// Giao dịch thanh toán (có thể thanh toán nhiều lần cho 1 HĐ)
export interface Payment {
    paymentId: string;   // Document ID
    invoiceId: string;   // FK → invoices.invoiceId
    tenantId: string;   // FK → tenants.tenantId
    roomId: string;   // FK → rooms.roomId
    buildingId: string;

    // Số tiền
    amount: number;   // Số tiền giao dịch này (VNĐ)

    // Phương thức
    method: PaymentMethod;

    // MoMo fields (chỉ có giá trị khi method = 'momo')
    momoOrderId: string;   // Order ID gửi lên MoMo
    momoTransactionId: string;   // Transaction ID MoMo trả về
    momoMessage: string;   // Message từ MoMo
    momoSignature: string;   // HMAC-SHA256 signature

    // Ngân hàng (khi chuyển khoản)
    bankRef: string;   // Số tham chiếu giao dịch ngân hàng

    status: PaymentStatus;
    paidAt: Timestamp | null;   // Thời điểm xác nhận thanh toán
    confirmedBy: string;   // FK → users.uid (admin xác nhận tiền mặt)
    receiptUrl: string;   // URL ảnh biên lai (Storage)
    note: string;
    createdAt: Timestamp | null;
}

// ─── Bảng 19: reports ────────────────────────────────────
// Báo cáo thống kê định kỳ (tạo tự động hoặc thủ công)
export interface Report {
    reportId: string;  // Document ID
    buildingId: string;  // FK → buildings
    type: ReportType;
    period: string;  // "2025-06", "2025-Q2", "2025"

    // Tài chính
    totalRevenue: number;  // Tổng doanh thu (VNĐ)
    totalExpense: number;  // Tổng chi phí bảo trì (VNĐ)
    netIncome: number;  // Lợi nhuận ròng = revenue - expense

    // Phòng
    totalRooms: number;
    occupiedRooms: number;
    vacantRooms: number;
    occupancyRate: number;  // % lấp đầy (0-100)

    // Người thuê
    totalTenants: number;
    newContracts: number;  // HĐ mới trong kỳ
    terminatedContracts: number;  // HĐ chấm dứt trong kỳ

    // Hóa đơn
    totalInvoices: number;
    paidInvoices: number;
    overdueInvoices: number;
    collectionRate: number;  // % thu hồi (paidInvoices / totalInvoices)

    // Sự cố
    totalIncidents: number;
    resolvedIncidents: number;
    avgResolutionTime: number;  // Giờ trung bình xử lý 1 sự cố

    // Dữ liệu vẽ biểu đồ (JSON linh hoạt)
    chartData: Record<string, number[]>;

    generatedBy: string;  // FK → users.uid
    generatedAt: Timestamp | null;
}

// ─── Bảng 20: momo_transactions ──────────────────────────
// Lưu raw request/response với MoMo để debug và đối soát
export interface MomoTransaction {
    txnId: string;  // Document ID
    paymentId: string;  // FK → payments.paymentId
    invoiceId: string;  // FK → invoices.invoiceId
    tenantId: string;  // FK → tenants.tenantId

    // Thông tin giao dịch
    partnerCode: string;  // "MOMOXXXX"
    orderId: string;  // Order ID gửi lên: "NTR-abc12345-1718000000000"
    requestId: string;  // Request ID: "REQ-1718000000000"
    amount: number;  // Số tiền (VNĐ)
    orderInfo: string;  // Mô tả: "Thanh toan hoa don thang 2025-06"

    // URL
    redirectUrl: string;  // Deep link app sau thanh toán: "nhatroapp://result"
    ipnUrl: string;  // URL nhận IPN callback từ MoMo
    requestType: MomoRequestType;

    // Response từ MoMo
    payUrl: string;  // URL thanh toán trên web
    deeplink: string;  // Deep link mở app MoMo
    qrCodeUrl: string;  // URL ảnh QR code

    // Xác thực
    signature: string;  // HMAC-SHA256 chữ ký

    // Kết quả
    resultCode: number;  // 0 = thành công, khác = lỗi
    message: string;  // Mô tả kết quả từ MoMo
    transId: string;  // Transaction ID từ MoMo (sau khi thanh toán)

    status: MomoTxnStatus;
    expireTime: Timestamp | null;  // Thời gian hết hạn QR / link

    // Raw data để debug
    rawRequest: string;  // JSON.stringify của request body gửi đi
    rawResponse: string;  // JSON.stringify của response nhận về

    createdAt: Timestamp | null;
    updatedAt: Timestamp | null;
}

// ─── Payload tạo giao dịch MoMo ──────────────────────────
export interface CreateMomoPaymentPayload {
    invoiceId: string;
    tenantId: string;
    amount: number;
    orderInfo: string;  // Không dấu tiếng Việt, không ký tự đặc biệt
}

// ─── Kết quả trả về khi tạo MoMo transaction ─────────────
export interface MomoPaymentResult {
    payUrl: string;
    deeplink: string;
    qrCodeUrl: string;
    orderId: string;
    requestId: string;
}

// ─── Payload tính toán hóa đơn ───────────────────────────
// Dùng trong màn hình InvoiceGenerateScreen
export interface GenerateInvoicePayload {
    roomId: string;
    contractId: string;
    tenantId: string;
    buildingId: string;
    month: string;    // "2025-06"
    electricStart: number;
    electricEnd: number;
    waterStart: number;
    waterEnd: number;
    additionalServices: AdditionalServiceItem[];
    generatedBy: string;    // uid admin tạo
}

export interface AdditionalServiceItem {
    serviceId: string;
    name: string;
    unit: string;
    quantity: number;
    unitPrice: number;
}

// ─── Invoice Redux state ──────────────────────────────────
export interface InvoiceState {
    invoices: Invoice[];
    selectedInvoice: Invoice | null;
    selectedInvoiceDetails: InvoiceDetail[];
    isLoading: boolean;
    isLoadingDetails: boolean;
    filterMonth: string;
    filterStatus: 'all' | InvoiceStatus;
    searchQuery: string;
    error: string | null;
    summary: InvoiceSummary;
}

export interface InvoiceSummary {
    totalCount: number;
    paidCount: number;
    unpaidCount: number;
    overdueCount: number;
    totalRevenue: number;
    pendingAmount: number;
    overdueAmount: number;
}