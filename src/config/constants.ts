export const COLLECTIONS = {
    USERS: 'users',
    BUILDINGS: 'buildings',
    ROOMS: 'rooms',
    TENANTS: 'tenants',
    CONTRACTS: 'contracts',
    SERVICES: 'services',
    ROOM_SERVICES: 'room_services',
    UTILITY_READINGS: 'utility_readings',
    INVOICES: 'invoices',
    INVOICE_DETAILS: 'invoice_details',
    PAYMENTS: 'payments',
    INCIDENTS: 'incidents',
    MAINTENANCE: 'maintenance',
    NOTIFICATIONS: 'notifications',
    AI_CHAT: 'ai_chat',
    CHAT_MESSAGES: 'chat_messages',
    ROOM_AMENITIES: 'room_amenities',
    FEEDBACK: 'feedback',
    REPORTS: 'reports',
    MOMO_TRANSACTIONS: 'momo_transactions',
} as const;

export const USER_ROLES = {
    ADMIN: 'admin',
    OWNER: 'owner',
    TENANT: 'tenant',
} as const;

export const ROOM_STATUS = {
    AVAILABLE: 'available',
    RENTED: 'rented',
    MAINTENANCE: 'maintenance',
    RESERVED: 'reserved',
} as const;

export const INVOICE_STATUS = {
    UNPAID: 'unpaid',
    PARTIAL: 'partial',
    PAID: 'paid',
    OVERDUE: 'overdue',
} as const;

export const APP_COLORS = {
    primary: '#2563EB',
    primaryLight: '#EFF6FF',
    success: '#16A34A',
    successLight: '#F0FDF4',
    danger: '#DC2626',
    dangerLight: '#FEF2F2',
    warning: '#D97706',
    warningLight: '#FFFBEB',
    gray: '#6B7280',
    grayLight: '#F9FAFB',
    white: '#FFFFFF',
    border: '#E5E7EB',
    text: '#111827',
    textMuted: '#6B7280',
};

// ── Font Be Vietnam Pro ────────────────────────────────
export const FONTS = {
    regular: 'BeVietnamPro_400Regular',
    medium: 'BeVietnamPro_500Medium',
    semiBold: 'BeVietnamPro_600SemiBold',
    bold: 'BeVietnamPro_700Bold',
};