// src/navigation/AdminNavigator.tsx
// Phân quyền: owner thấy tất cả, admin bị ẩn hợp đồng / hóa đơn / thống kê

import React from 'react';
import { Text } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { APP_COLORS } from '../config/constants';
import { usePermission } from '../hooks/usePermission';

// ── Tab chính ─────────────────────────────────────────────
import DashboardScreen from '../screens/admin/DashboardScreen';
import RoomListScreen from '../screens/admin/rooms/RoomListScreen';
import TenantListScreen from '../screens/admin/tenants/TenantListScreen';
import InvoiceListScreen from '../screens/admin/invoices/InvoiceListScreen';
import StatisticsScreen from '../screens/admin/stats/StatisticsScreen';
import ProfileScreen from '../screens/admin/ProfileScreen';

// ── Stack screens ─────────────────────────────────────────
import RoomDetailScreen from '../screens/admin/rooms/RoomDetailScreen';
import RoomFormScreen from '../screens/admin/rooms/RoomFormScreen';
import TenantDetailScreen from '../screens/admin/tenants/TenantDetailScreen';
import ContractListScreen from '../screens/admin/contracts/ContractListScreen';
import ContractFormScreen from '../screens/admin/contracts/ContractFormScreen';
import InvoiceGenerateScreen from '../screens/admin/invoices/InvoiceGenerateScreen';
import ServiceManageScreen from '../screens/admin/services/ServiceManageScreen';
import IncidentManageScreen from '../screens/admin/incidents/IncidentManageScreen';
import AIChatScreen from '../screens/tenant/AIChatScreen';
import MaintenanceScreen from '../screens/admin/incidents/MaintenanceScreen';
import ChatListScreen from '../screens/chat/ChatListScreen';
import ChatRoomScreen from '../screens/chat/ChatRoomScreen';
import RoomAmenityScreen from '../screens/admin/rooms/RoomAmenityScreen';
import InvoiceDetailScreen from '../screens/admin/invoices/InvoiceDetailScreen';
import FeedbackManageScreen from '../screens/admin/feedback/FeedbackManageScreen';
import TenantEditScreen from '../screens/admin/tenants/TenantEditScreen';
import ServiceRequestManageScreen from '../screens/admin/services/ServiceRequestManageScreen';
import NotificationScreen from '../screens/NotificationScreen';
import ContractDetailScreen from '../screens/admin/contracts/ContractDetailScreen';
import ChangePasswordScreen from '../screens/tenant/ChangePasswordScreen';

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

const TAB_ICONS: Record<string, string> = {
    Dashboard: '🏠', RoomList: '🚪', Tenants: '👥',
    Invoices: '📄', Statistics: '📊', Profile: '⚙️',
};

function AdminTabs() {
    const { can } = usePermission();

    return (
        <Tab.Navigator
            screenOptions={({ route }) => ({
                headerShown: false,
                tabBarActiveTintColor: APP_COLORS.primary,
                tabBarInactiveTintColor: APP_COLORS.gray,
                tabBarStyle: {
                    backgroundColor: '#FFFFFF',
                    borderTopColor: '#E5E7EB',
                    height: 62,
                    paddingBottom: 8,
                    paddingTop: 4,
                },
                tabBarIcon: ({ focused }) => (
                    <Text style={{ fontSize: focused ? 22 : 20 }}>
                        {TAB_ICONS[route.name] ?? '●'}
                    </Text>
                ),
            })}
        >
            {can('dashboard') && (
                <Tab.Screen name="Dashboard" component={DashboardScreen} options={{ tabBarLabel: 'Tổng quan' }} />
            )}
            {can('rooms') && (
                <Tab.Screen name="RoomList" component={RoomListScreen} options={{ tabBarLabel: 'Phòng' }} />
            )}
            {can('tenants') && (
                <Tab.Screen name="Tenants" component={TenantListScreen} options={{ tabBarLabel: 'Người thuê' }} />
            )}
            {can('invoices') && (
                <Tab.Screen name="Invoices" component={InvoiceListScreen} options={{ tabBarLabel: 'Hóa đơn' }} />
            )}
            {can('statistics') && (
                <Tab.Screen name="Statistics" component={StatisticsScreen} options={{ tabBarLabel: 'Thống kê' }} />
            )}
            <Tab.Screen name="Profile" component={ProfileScreen} options={{ tabBarLabel: 'Cài đặt' }} />
        </Tab.Navigator>
    );
}

export default function AdminNavigator() {
    const { can } = usePermission();

    return (
        <Stack.Navigator screenOptions={{ headerShown: false }}>
            <Stack.Screen name="AdminTabs" component={AdminTabs} />

            {/* Phòng, người thuê */}
            <Stack.Screen name="RoomDetail" component={RoomDetailScreen} />
            <Stack.Screen name="RoomForm" component={RoomFormScreen} />
            <Stack.Screen name="RoomAmenity" component={RoomAmenityScreen} />
            <Stack.Screen name="TenantDetail" component={TenantDetailScreen} />
            <Stack.Screen name="TenantEdit" component={TenantEditScreen} />

            {/* Hợp đồng — chỉ chủ trọ */}
            {can('contracts') && <Stack.Screen name="ContractList" component={ContractListScreen} />}
            {can('contracts') && <Stack.Screen name="ContractForm" component={ContractFormScreen} />}
            {can('contracts') && <Stack.Screen name="ContractDetail" component={ContractDetailScreen} />}

            {/* Hóa đơn — chỉ chủ trọ */}
            {can('invoices') && <Stack.Screen name="InvoiceGenerate" component={InvoiceGenerateScreen} />}
            {can('invoices') && <Stack.Screen name="InvoiceDetail" component={InvoiceDetailScreen} />}

            {/* Dịch vụ, sự cố */}
            <Stack.Screen name="Services" component={ServiceManageScreen} />
            <Stack.Screen name="ServiceRequests" component={ServiceRequestManageScreen} />
            <Stack.Screen name="Incidents" component={IncidentManageScreen} />
            <Stack.Screen name="Maintenance" component={MaintenanceScreen} />

            {/* Đánh giá */}
            {can('feedback') && <Stack.Screen name="FeedbackManage" component={FeedbackManageScreen} />}

            {/* Chung */}
            <Stack.Screen name="AIChat" component={AIChatScreen} />
            <Stack.Screen name="ChatList" component={ChatListScreen} />
            <Stack.Screen name="ChatRoom" component={ChatRoomScreen} />
            <Stack.Screen name="Notifications" component={NotificationScreen} />
            <Stack.Screen name="ChangePassword" component={ChangePasswordScreen} />
        </Stack.Navigator>
    );
}