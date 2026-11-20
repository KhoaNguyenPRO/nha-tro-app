// src/store/index.ts — thêm invoiceReducer

import { configureStore } from '@reduxjs/toolkit';
import { TypedUseSelectorHook, useDispatch, useSelector } from 'react-redux';

import authReducer from './slices/authSlice';
import roomReducer from './slices/roomSlice';
import invoiceReducer from './slices/invoiceSlice';   // ← THÊM

export const store = configureStore({
    reducer: {
        auth: authReducer,
        rooms: roomReducer,
        invoices: invoiceReducer,                         // ← THÊM
    },
    middleware: (getDefault) =>
        getDefault({ serializableCheck: false }),
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;

export const useAppDispatch = () => useDispatch<AppDispatch>();
export const useAppSelector: TypedUseSelectorHook<RootState> = useSelector;