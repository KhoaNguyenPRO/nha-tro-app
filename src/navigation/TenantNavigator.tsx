// src/navigation/TenantNavigator.tsx

import React from 'react';
import { Text } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { APP_COLORS } from '../config/constants';

// Tab screens
import TenantHomeScreen from '../screens/tenant/TenantHomeScreen';
import InvoiceListTenantScreen from '../screens/tenant/InvoiceListTenantScreen';
import AIChatScreen from '../screens/tenant/AIChatScreen';
import IncidentReportScreen from '../screens/tenant/IncidentReportScreen';
import TenantProfileScreen from '../screens/tenant/TenantProfileScreen';

// Stack screens
import PaymentScreen from '../screens/tenant/PaymentScreen';
import ContractViewScreen from '../screens/tenant/ContractViewScreen';
import ChangePasswordScreen from '../screens/tenant/ChangePasswordScreen';
import ChatListScreen from '../screens/chat/ChatListScreen';
import ChatRoomScreen from '../screens/chat/ChatRoomScreen';
import FeedbackScreen from '../screens/tenant/FeedbackScreen';
import RoomViewScreen from '../screens/tenant/RoomViewScreen';
import TenantServiceScreen from '../screens/tenant/TenantServiceScreen';
import NotificationScreen from '../screens/NotificationScreen';

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

const TAB_ICONS: Record<string, string> = {
    Home: '🏠',
    Invoices: '📄',
    Chat: '🤖',
    Incidents: '🔧',
    Profile: '⚙️',
};

function TenantTabs() {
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
            <Tab.Screen name="Home" component={TenantHomeScreen} options={{ tabBarLabel: 'Trang chủ' }} />
            <Tab.Screen name="Invoices" component={InvoiceListTenantScreen} options={{ tabBarLabel: 'Hóa đơn' }} />
            <Tab.Screen name="Chat" component={AIChatScreen} options={{ tabBarLabel: 'Trợ lý AI' }} />
            <Tab.Screen name="Incidents" component={IncidentReportScreen} options={{ tabBarLabel: 'Báo sự cố' }} />
            <Tab.Screen name="Profile" component={TenantProfileScreen} options={{ tabBarLabel: 'Cài đặt' }} />
        </Tab.Navigator>
    );
}

export default function TenantNavigator() {
    return (
        <Stack.Navigator screenOptions={{ headerShown: false }}>
            <Stack.Screen name="TenantTabs" component={TenantTabs} />
            <Stack.Screen name="Payment" component={PaymentScreen} />
            <Stack.Screen name="ContractView" component={ContractViewScreen} />
            <Stack.Screen name="ChangePassword" component={ChangePasswordScreen} />
            <Stack.Screen name="ChatList" component={ChatListScreen} />
            <Stack.Screen name="ChatRoom" component={ChatRoomScreen} />
            <Stack.Screen name="Feedback" component={FeedbackScreen} />
            <Stack.Screen name="RoomView" component={RoomViewScreen} />
            <Stack.Screen name="TenantServices" component={TenantServiceScreen} />
            <Stack.Screen name="Notifications" component={NotificationScreen} />

            <Stack.Screen
                name="Incidents"
                component={IncidentReportScreen}
                options={{
                    headerShown: true,
                    title: 'Báo sự cố / Hỏng hóc',
                    headerBackTitle: 'Quay lại',
                }}
            />
        </Stack.Navigator>
    );
}