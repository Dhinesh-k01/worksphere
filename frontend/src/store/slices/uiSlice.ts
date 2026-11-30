import { createSlice, PayloadAction } from '@reduxjs/toolkit';

interface UiState {
  mobileDrawerOpen: boolean;
}

const initialState: UiState = {
  mobileDrawerOpen: false,
};

const uiSlice = createSlice({
  name: 'ui',
  initialState,
  reducers: {
    setMobileDrawerOpen(state, action: PayloadAction<boolean>) {
      state.mobileDrawerOpen = action.payload;
    },
    toggleMobileDrawer(state) {
      state.mobileDrawerOpen = !state.mobileDrawerOpen;
    },
  },
});

export const { setMobileDrawerOpen, toggleMobileDrawer } = uiSlice.actions;
export default uiSlice.reducer;
