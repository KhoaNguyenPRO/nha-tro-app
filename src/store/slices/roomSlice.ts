import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { Room } from '../../types';

interface RoomState {
    rooms: Room[];
    selectedRoom: Room | null;
    isLoading: boolean;
    filter: 'all' | 'available' | 'rented' | 'maintenance';
    searchQuery: string;
}

const initialState: RoomState = {
    rooms: [],
    selectedRoom: null,
    isLoading: false,
    filter: 'all',
    searchQuery: '',
};

const roomSlice = createSlice({
    name: 'rooms',
    initialState,
    reducers: {
        setRooms: (state, action: PayloadAction<Room[]>) => {
            state.rooms = action.payload;
            state.isLoading = false;
        },
        setSelectedRoom: (state, action: PayloadAction<Room | null>) => {
            state.selectedRoom = action.payload;
        },
        setLoading: (state, action: PayloadAction<boolean>) => {
            state.isLoading = action.payload;
        },
        setFilter: (state, action: PayloadAction<RoomState['filter']>) => {
            state.filter = action.payload;
        },
        setSearchQuery: (state, action: PayloadAction<string>) => {
            state.searchQuery = action.payload;
        },
    },
});

export const { setRooms, setSelectedRoom, setLoading, setFilter, setSearchQuery } =
    roomSlice.actions;
export default roomSlice.reducer;