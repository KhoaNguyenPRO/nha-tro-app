// src/store/slices/invoiceSlice.ts

import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { Invoice, InvoiceDetail } from '../../types';

// ─── Shape của state ──────────────────────────────────────
interface InvoiceState {
    // Danh sách hóa đơn (admin xem tất cả / tenant xem của mình)
    invoices: Invoice[];

    // Hóa đơn đang được chọn để xem chi tiết hoặc thanh toán
    selectedInvoice: Invoice | null;

    // Chi tiết dòng hóa đơn (điện, nước, dịch vụ...)
    selectedInvoiceDetails: InvoiceDetail[];

    // Loading states
    isLoading: boolean;
    isLoadingDetails: boolean;

    // Filter tháng đang xem (YYYY-MM)
    filterMonth: string;

    // Filter trạng thái
    filterStatus: 'all' | 'unpaid' | 'paid' | 'overdue' | 'partial';

    // Tìm kiếm theo mã HĐ hoặc số phòng
    searchQuery: string;

    // Lỗi nếu có
    error: string | null;

    // Tổng hợp nhanh (dùng cho header thống kê)
    summary: {
        totalCount: number;
        paidCount: number;
        unpaidCount: number;
        overdueCount: number;
        totalRevenue: number;  // Tổng đã thu
        pendingAmount: number;  // Tổng chưa thu
        overdueAmount: number;  // Tổng quá hạn
    };
}

// ─── Tháng hiện tại mặc định ─────────────────────────────
function getCurrentMonth(): string {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}`;
}

// ─── Initial state ────────────────────────────────────────
const initialState: InvoiceState = {
    invoices: [],
    selectedInvoice: null,
    selectedInvoiceDetails: [],
    isLoading: true,
    isLoadingDetails: false,
    filterMonth: getCurrentMonth(),
    filterStatus: 'all',
    searchQuery: '',
    error: null,
    summary: {
        totalCount: 0,
        paidCount: 0,
        unpaidCount: 0,
        overdueCount: 0,
        totalRevenue: 0,
        pendingAmount: 0,
        overdueAmount: 0,
    },
};

// ─── Slice ────────────────────────────────────────────────
const invoiceSlice = createSlice({
    name: 'invoices',
    initialState,
    reducers: {

        // ── Gọi khi onSnapshot trả dữ liệu mới ──────────────
        setInvoices(state, action: PayloadAction<Invoice[]>) {
            state.invoices = action.payload;
            state.isLoading = false;
            state.error = null;

            // Tính summary tự động mỗi khi danh sách thay đổi
            const all = action.payload;

            const paid = all.filter((i) => i.status === 'paid');
            const unpaid = all.filter((i) => i.status === 'unpaid');
            const overdue = all.filter((i) => i.status === 'overdue');

            const sum = (arr: Invoice[], key: keyof Invoice) =>
                arr.reduce((total, inv) => total + (Number(inv[key]) || 0), 0);

            state.summary = {
                totalCount: all.length,
                paidCount: paid.length,
                unpaidCount: unpaid.length + all.filter((i) => i.status === 'partial').length,
                overdueCount: overdue.length,
                totalRevenue: sum(paid, 'totalAmount'),
                pendingAmount: sum(unpaid, 'remainingAmount'),
                overdueAmount: sum(overdue, 'remainingAmount'),
            };
        },

        // ── Chọn hóa đơn để xem / thanh toán ────────────────
        setSelectedInvoice(state, action: PayloadAction<Invoice | null>) {
            state.selectedInvoice = action.payload;
            state.selectedInvoiceDetails = []; // Reset details khi đổi HĐ
        },

        // ── Lưu chi tiết dòng của hóa đơn ───────────────────
        setInvoiceDetails(state, action: PayloadAction<InvoiceDetail[]>) {
            state.selectedInvoiceDetails = action.payload;
            state.isLoadingDetails = false;
        },

        // ── Cập nhật 1 hóa đơn trong danh sách ──────────────
        // Dùng sau khi thanh toán thành công (không cần fetch lại tất cả)
        updateInvoiceInList(state, action: PayloadAction<Invoice>) {
            const idx = state.invoices.findIndex(
                (inv) => inv.invoiceId === action.payload.invoiceId
            );
            if (idx !== -1) {
                state.invoices[idx] = action.payload;
            }

            // Cập nhật selectedInvoice nếu đang xem đúng cái này
            if (state.selectedInvoice?.invoiceId === action.payload.invoiceId) {
                state.selectedInvoice = action.payload;
            }

            // Tính lại summary
            const all = state.invoices;
            const paid = all.filter((i) => i.status === 'paid');
            const unpaid = all.filter((i) => i.status === 'unpaid');
            const overdue = all.filter((i) => i.status === 'overdue');

            const sum = (arr: Invoice[], key: keyof Invoice) =>
                arr.reduce((total, inv) => total + (Number(inv[key]) || 0), 0);

            state.summary = {
                totalCount: all.length,
                paidCount: paid.length,
                unpaidCount: unpaid.length + all.filter((i) => i.status === 'partial').length,
                overdueCount: overdue.length,
                totalRevenue: sum(paid, 'totalAmount'),
                pendingAmount: sum(unpaid, 'remainingAmount'),
                overdueAmount: sum(overdue, 'remainingAmount'),
            };
        },

        // ── Filter theo tháng ────────────────────────────────
        setFilterMonth(state, action: PayloadAction<string>) {
            state.filterMonth = action.payload;
            state.isLoading = true; // Báo loading khi đổi tháng
        },

        // ── Filter theo trạng thái ───────────────────────────
        setFilterStatus(state, action: PayloadAction<InvoiceState['filterStatus']>) {
            state.filterStatus = action.payload;
        },

        // ── Tìm kiếm ─────────────────────────────────────────
        setSearchQuery(state, action: PayloadAction<string>) {
            state.searchQuery = action.payload;
        },

        // ── Reset về tháng hiện tại ──────────────────────────
        resetFilters(state) {
            state.filterMonth = getCurrentMonth();
            state.filterStatus = 'all';
            state.searchQuery = '';
        },

        // ── Loading states ───────────────────────────────────
        setLoading(state, action: PayloadAction<boolean>) {
            state.isLoading = action.payload;
        },

        setLoadingDetails(state, action: PayloadAction<boolean>) {
            state.isLoadingDetails = action.payload;
        },

        // ── Lỗi ─────────────────────────────────────────────
        setError(state, action: PayloadAction<string | null>) {
            state.error = action.payload;
            state.isLoading = false;
        },

        // ── Xóa 1 hóa đơn khỏi list (khi admin hủy HĐ) ─────
        removeInvoiceFromList(state, action: PayloadAction<string>) {
            state.invoices = state.invoices.filter(
                (inv) => inv.invoiceId !== action.payload
            );
            if (state.selectedInvoice?.invoiceId === action.payload) {
                state.selectedInvoice = null;
            }
        },
    },
});

// ─── Export actions ───────────────────────────────────────
export const {
    setInvoices,
    setSelectedInvoice,
    setInvoiceDetails,
    updateInvoiceInList,
    setFilterMonth,
    setFilterStatus,
    setSearchQuery,
    resetFilters,
    setLoading,
    setLoadingDetails,
    setError,
    removeInvoiceFromList,
} = invoiceSlice.actions;

// ─── Selector helpers (dùng trong component) ─────────────
// Cách dùng: const filtered = useAppSelector(selectFilteredInvoices);
export const selectFilteredInvoices = (state: {
    invoices: InvoiceState;
}): Invoice[] => {
    const { invoices, filterStatus, searchQuery } = state.invoices;

    return invoices.filter((inv) => {
        // Lọc theo trạng thái
        const matchStatus =
            filterStatus === 'all' || inv.status === filterStatus;

        // Tìm theo mã HĐ hoặc tháng
        const q = searchQuery.toLowerCase();
        const matchSearch =
            !q ||
            inv.invoiceCode.toLowerCase().includes(q) ||
            inv.month.includes(q);

        return matchStatus && matchSearch;
    });
};

export default invoiceSlice.reducer;