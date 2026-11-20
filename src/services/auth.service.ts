// src/services/auth.service.ts

import {
    signInWithEmailAndPassword,
    createUserWithEmailAndPassword,
    signOut,
    sendPasswordResetEmail,
    updatePassword,
    EmailAuthProvider,
    reauthenticateWithCredential,
} from 'firebase/auth';
import {
    doc, setDoc, getDoc,
    updateDoc, serverTimestamp,
} from 'firebase/firestore';

import { auth, db } from '../config/firebase';
import { COLLECTIONS } from '../config/constants';
import { User } from '../types';

// ─────────────────────────────────────────────────────────
// Đăng nhập
// ─────────────────────────────────────────────────────────
export async function loginWithEmail(
    email: string,
    password: string
): Promise<User> {
    const cred = await signInWithEmailAndPassword(auth, email, password);

    const userSnap = await getDoc(
        doc(db, COLLECTIONS.USERS, cred.user.uid)
    );

    if (!userSnap.exists()) {
        await signOut(auth);
        throw new Error('Tài khoản không tồn tại trong hệ thống.');
    }

    const userData = { uid: userSnap.id, ...userSnap.data() } as User;

    if (userData.status === 'blocked') {
        await signOut(auth);
        throw new Error('Tài khoản đã bị khóa. Liên hệ quản trị viên.');
    }

    await updateDoc(doc(db, COLLECTIONS.USERS, cred.user.uid), {
        lastLoginAt: serverTimestamp(),
    });

    return userData;
}

// ─────────────────────────────────────────────────────────
// Đăng ký tài khoản mới (tenant)
// FIX: thêm đủ các field bắt buộc của User type
// ─────────────────────────────────────────────────────────
export async function registerWithEmail(params: {
    email: string;
    password: string;
    displayName: string;
    phone: string;
}): Promise<User> {
    const { email, password, displayName, phone } = params;

    const cred = await createUserWithEmailAndPassword(auth, email, password);

    // FIX: khai báo as any để tránh lỗi type khi User có nhiều field optional
    const userData: any = {
        uid: cred.user.uid,
        email,
        displayName,
        phone,
        role: 'tenant',
        status: 'active',
        avatarUrl: '',
        fcmToken: '',
        // Các field bắt buộc còn lại — để trống mặc định
        lastLoginAt: null,
        address: '',
        dateOfBirth: null,
        gender: '',
    };

    await setDoc(doc(db, COLLECTIONS.USERS, cred.user.uid), {
        ...userData,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
    });

    return userData as User;
}

// ─────────────────────────────────────────────────────────
// Đăng xuất
// ─────────────────────────────────────────────────────────
export async function logout(): Promise<void> {
    await signOut(auth);
}

// ─────────────────────────────────────────────────────────
// Quên mật khẩu
// ─────────────────────────────────────────────────────────
export async function resetPassword(email: string): Promise<void> {
    await sendPasswordResetEmail(auth, email);
}

// ─────────────────────────────────────────────────────────
// Đổi mật khẩu
// ─────────────────────────────────────────────────────────
export async function changePassword(
    currentPassword: string,
    newPassword: string
): Promise<void> {
    const user = auth.currentUser;
    if (!user?.email) throw new Error('Chưa đăng nhập.');

    const credential = EmailAuthProvider.credential(user.email, currentPassword);
    await reauthenticateWithCredential(user, credential);
    await updatePassword(user, newPassword);
}

// ─────────────────────────────────────────────────────────
// Lấy thông tin user hiện tại
// ─────────────────────────────────────────────────────────
export async function getCurrentUserData(): Promise<User | null> {
    const firebaseUser = auth.currentUser;
    if (!firebaseUser) return null;

    const snap = await getDoc(doc(db, COLLECTIONS.USERS, firebaseUser.uid));
    if (!snap.exists()) return null;

    return { uid: snap.id, ...snap.data() } as User;
}

// ─────────────────────────────────────────────────────────
// Cập nhật FCM token
// ─────────────────────────────────────────────────────────
export async function updateFcmToken(
    uid: string,
    token: string
): Promise<void> {
    await updateDoc(doc(db, COLLECTIONS.USERS, uid), {
        fcmToken: token,
        updatedAt: serverTimestamp(),
    });
}