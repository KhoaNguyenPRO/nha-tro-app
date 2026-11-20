// src/hooks/useAuth.ts

import { useEffect, useCallback } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc, updateDoc, serverTimestamp } from 'firebase/firestore';

import { auth, db } from '../config/firebase';
import { COLLECTIONS } from '../config/constants';
import { useAppDispatch, useAppSelector } from '../store';
import {
    setUser,
    setLoading,
    logoutUser,
    updateFcmToken,
} from '../store/slices/authSlice';
import { User, UserRole } from '../types';

// ─────────────────────────────────────────────────────────
// useAuth
// Hook trung tâm quản lý xác thực
// Dùng ở AppNavigator để lắng nghe session
// Dùng ở bất kỳ component nào cần thông tin user
// ─────────────────────────────────────────────────────────
export function useAuth() {
    const dispatch = useAppDispatch();
    const {
        user,
        isAuthenticated,
        isLoading,
        error,
    } = useAppSelector((s) => s.auth);

    // ── Lắng nghe Firebase Auth state ─────────────────────
    // Chạy 1 lần khi app khởi động
    // Tự động cập nhật khi đăng nhập / đăng xuất
    useEffect(() => {
        dispatch(setLoading(true));

        const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
            if (!firebaseUser) {
                // Chưa đăng nhập hoặc vừa đăng xuất
                dispatch(setUser(null));
                return;
            }

            try {
                // Lấy thông tin đầy đủ từ Firestore (có role, status...)
                const userSnap = await getDoc(
                    doc(db, COLLECTIONS.USERS, firebaseUser.uid)
                );

                if (!userSnap.exists()) {
                    // UID có trong Auth nhưng không có trong Firestore
                    // → Có thể bị xóa thủ công → đăng xuất luôn
                    console.warn('User document không tồn tại:', firebaseUser.uid);
                    dispatch(setUser(null));
                    await auth.signOut();
                    return;
                }

                const userData = { uid: userSnap.id, ...userSnap.data() } as User;

                // Kiểm tra tài khoản có bị khóa không
                if (userData.status === 'blocked') {
                    console.warn('Tài khoản bị khóa:', firebaseUser.uid);
                    dispatch(setUser(null));
                    await auth.signOut();
                    return;
                }

                dispatch(setUser(userData));
            } catch (err) {
                console.error('Lỗi lấy thông tin user:', err);
                dispatch(setUser(null));
            }
        });

        // Cleanup khi component unmount
        return () => unsubscribe();
    }, []);

    // ── Kiểm tra quyền ────────────────────────────────────
    const hasRole = useCallback(
        (...roles: UserRole[]): boolean => {
            if (!user) return false;
            return roles.includes(user.role);
        },
        [user]
    );

    const isAdmin = user?.role === 'admin';
    const isOwner = user?.role === 'owner' || isAdmin;
    const isTenant = user?.role === 'tenant';

    // ── Đăng xuất ─────────────────────────────────────────
    const logout = useCallback(() => {
        dispatch(logoutUser());
    }, [dispatch]);

    // ── Cập nhật FCM token vào Firestore ──────────────────
    const saveFcmToken = useCallback(
        async (token: string) => {
            if (!user?.uid) return;
            try {
                await updateDoc(doc(db, COLLECTIONS.USERS, user.uid), {
                    fcmToken: token,
                    updatedAt: serverTimestamp(),
                });
                dispatch(updateFcmToken(token));
            } catch (err) {
                console.error('Lỗi lưu FCM token:', err);
            }
        },
        [user?.uid]
    );

    return {
        // State
        user,
        isAuthenticated,
        isLoading,
        error,

        // Thông tin role nhanh
        isAdmin,
        isOwner,
        isTenant,

        // Helpers
        hasRole,
        logout,
        saveFcmToken,
    };
}