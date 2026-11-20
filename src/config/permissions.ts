// src/config/permissions.ts
// Bảng phân quyền: mỗi role được dùng những chức năng nào

export type Role = 'owner' | 'admin' | 'tenant';

export type Feature =
    | 'dashboard' | 'rooms' | 'tenants' | 'contracts' | 'invoices'
    | 'services' | 'incidents' | 'statistics' | 'feedback'
    | 'buildings' | 'chat' | 'notifications';

const ALL: Feature[] = [
    'dashboard', 'rooms', 'tenants', 'contracts', 'invoices',
    'services', 'incidents', 'statistics', 'feedback',
    'buildings', 'chat', 'notifications',
];

export const ROLE_PERMISSIONS: Record<Role, Feature[]> = {
    // Chủ trọ: toàn quyền
    owner: ALL,

    // Admin (quản lý): vận hành, KHÔNG có hợp đồng / hóa đơn / thống kê / khu trọ
    admin: [
        'dashboard', 'rooms', 'tenants',
        'services', 'incidents', 'feedback',
        'chat', 'notifications',
    ],

    // Người thuê dùng TenantNavigator riêng
    tenant: [],
};

export function can(role: string | undefined, feature: Feature): boolean {
    if (!role) return false;
    return ROLE_PERMISSIONS[role as Role]?.includes(feature) ?? false;
}