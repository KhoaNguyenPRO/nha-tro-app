// src/navigation/AppNavigator.tsx
// Root navigator — tự điều hướng theo Auth state & Role

import React, { useEffect } from 'react';
import { View, ActivityIndicator, StyleSheet } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { useAuth } from '../hooks/useAuth';
import { useNotification } from '../hooks/useNotification';
import { APP_COLORS } from '../config/constants';

// Auth screens
import LoginScreen from '../screens/auth/LoginScreen';
import RegisterScreen from '../screens/auth/RegisterScreen';

// Role navigators
import AdminNavigator from './AdminNavigator';
import TenantNavigator from './TenantNavigator';

const Stack = createNativeStackNavigator();

// Component con để dùng hook sau khi có user
function AppContent() {
    const { user, isAuthenticated, isLoading } = useAuth();

    // Đăng ký push notification khi đã login
    useNotification(user?.uid);

    if (isLoading) {
        return (
            <View style={styles.loadingCenter}>
                <ActivityIndicator size="large" color={APP_COLORS.primary} />
            </View>
        );
    }

    const getHomeScreen = () => {
        if (!user) return null;
        switch (user.role) {
            case 'admin':
            case 'owner':
                return <Stack.Screen name="Admin" component={AdminNavigator} />;
            case 'tenant':
                return <Stack.Screen name="Tenant" component={TenantNavigator} />;
            default:
                return null;
        }
    };

    return (
        <Stack.Navigator screenOptions={{ headerShown: false }}>
            {!isAuthenticated ? (
                <>
                    <Stack.Screen name="Login" component={LoginScreen} />
                    <Stack.Screen name="Register" component={RegisterScreen} />
                </>
            ) : (
                getHomeScreen()
            )}
        </Stack.Navigator>
    );
}

export default function AppNavigator() {
    return (
        <NavigationContainer>
            <AppContent />
        </NavigationContainer>
    );
}

const styles = StyleSheet.create({
    loadingCenter: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#FFFFFF',
    },
});
