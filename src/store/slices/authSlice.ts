import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import {
    signInWithEmailAndPassword,
    createUserWithEmailAndPassword,
    signOut,
    updateProfile,
} from 'firebase/auth';
import {
    doc,
    setDoc,
    getDoc,
    serverTimestamp,
    updateDoc,
} from 'firebase/firestore';
import { auth, db } from '../../config/firebase';
import { COLLECTIONS } from '../../config/constants';
import { User } from '../../types';

// ---- STATE ----
interface AuthState {
    user: User | null;
    isLoading: boolean;
    isAuthenticated: boolean;
    error: string | null;
}

const initialState: AuthState = {
    user: null,
    isLoading: false,
    isAuthenticated: false,
    error: null,
};

// ---- ASYNC THUNKS ----

// Đăng nhập
export const loginUser = createAsyncThunk(
    'auth/login',
    async (
        { email, password }: { email: string; password: string },
        { rejectWithValue }
    ) => {
        try {
            const credential = await signInWithEmailAndPassword(auth, email, password);

            // Lấy thông tin user từ Firestore (có role, status,...)
            const userDoc = await getDoc(
                doc(db, COLLECTIONS.USERS, credential.user.uid)
            );

            if (!userDoc.exists()) {
                throw new Error('Tài khoản không tồn tại trong hệ thống.');
            }

            const userData = userDoc.data() as User;

            if (userData.status === 'blocked') {
                await signOut(auth);
                throw new Error('Tài khoản của bạn đã bị khóa. Vui lòng liên hệ quản trị viên.');
            }

            // Cập nhật lastLoginAt
            await updateDoc(doc(db, COLLECTIONS.USERS, credential.user.uid), {
                lastLoginAt: serverTimestamp(),
            });

            return userData;
        } catch (error: any) {
            const msg = mapFirebaseError(error.code) || error.message;
            return rejectWithValue(msg);
        }
    }
);

// Đăng ký (dùng cho tenant tự đăng ký)
export const registerTenant = createAsyncThunk(
    'auth/register',
    async (
        payload: {
            email: string;
            password: string;
            displayName: string;
            phone: string;
        },
        { rejectWithValue }
    ) => {
        try {
            const credential = await createUserWithEmailAndPassword(
                auth,
                payload.email,
                payload.password
            );

            await updateProfile(credential.user, {
                displayName: payload.displayName,
            });

            // Tạo document user trong Firestore với role = 'tenant'
            const newUser: User = {
                uid: credential.user.uid,
                email: payload.email,
                displayName: payload.displayName,
                phone: payload.phone,
                avatarUrl: '',
                role: 'tenant',
                status: 'active',
                address: '',
                dateOfBirth: null as any,
                gender: 'other',
                fcmToken: '',
                lastLoginAt: null as any,
                createdAt: null as any,
                updatedAt: null as any,
            };

            await setDoc(doc(db, COLLECTIONS.USERS, credential.user.uid), {
                ...newUser,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
                lastLoginAt: serverTimestamp(),
            });

            return newUser;
        } catch (error: any) {
            const msg = mapFirebaseError(error.code) || error.message;
            return rejectWithValue(msg);
        }
    }
);

// Đăng xuất
export const logoutUser = createAsyncThunk('auth/logout', async () => {
    await signOut(auth);
});

// ---- HELPER: Dịch lỗi Firebase sang tiếng Việt ----
function mapFirebaseError(code: string): string {
    const errors: Record<string, string> = {
        'auth/user-not-found': 'Email không tồn tại trong hệ thống.',
        'auth/wrong-password': 'Mật khẩu không đúng.',
        'auth/email-already-in-use': 'Email này đã được đăng ký.',
        'auth/invalid-email': 'Địa chỉ email không hợp lệ.',
        'auth/weak-password': 'Mật khẩu phải có ít nhất 6 ký tự.',
        'auth/too-many-requests': 'Quá nhiều lần thử. Vui lòng thử lại sau.',
        'auth/network-request-failed': 'Lỗi kết nối mạng. Kiểm tra internet.',
        'auth/invalid-credential': 'Email hoặc mật khẩu không đúng.',
    };
    return errors[code] || '';
}

// ---- SLICE ----
const authSlice = createSlice({
    name: 'auth',
    initialState,
    reducers: {
        // Gọi khi onAuthStateChanged xác nhận session còn hợp lệ
        setUser: (state, action: PayloadAction<User | null>) => {
            state.user = action.payload;
            state.isAuthenticated = !!action.payload;
            state.isLoading = false;
        },
        clearError: (state) => {
            state.error = null;
        },
        setLoading: (state, action: PayloadAction<boolean>) => {
            state.isLoading = action.payload;
        },
        // Cập nhật FCM token
        updateFcmToken: (state, action: PayloadAction<string>) => {
            if (state.user) state.user.fcmToken = action.payload;
        },
    },
    extraReducers: (builder) => {
        // LOGIN
        builder
            .addCase(loginUser.pending, (state) => {
                state.isLoading = true;
                state.error = null;
            })
            .addCase(loginUser.fulfilled, (state, action) => {
                state.isLoading = false;
                state.user = action.payload;
                state.isAuthenticated = true;
            })
            .addCase(loginUser.rejected, (state, action) => {
                state.isLoading = false;
                state.error = action.payload as string;
            });

        // REGISTER
        builder
            .addCase(registerTenant.pending, (state) => {
                state.isLoading = true;
                state.error = null;
            })
            .addCase(registerTenant.fulfilled, (state, action) => {
                state.isLoading = false;
                state.user = action.payload;
                state.isAuthenticated = true;
            })
            .addCase(registerTenant.rejected, (state, action) => {
                state.isLoading = false;
                state.error = action.payload as string;
            });

        // LOGOUT
        builder.addCase(logoutUser.fulfilled, (state) => {
            state.user = null;
            state.isAuthenticated = false;
            state.isLoading = false;
        });
    },
});

export const { setUser, clearError, setLoading, updateFcmToken } =
    authSlice.actions;
export default authSlice.reducer;