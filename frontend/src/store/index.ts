import { configureStore } from '@reduxjs/toolkit';
import authReducer from './slices/authSlice';
import dashboardReducer from './slices/dashboardSlice';
import metaReducer from './slices/metaSlice';
import notificationReducer from './slices/notificationSlice';
import onboardingReducer from './slices/onboardingSlice';
import uiReducer from './slices/uiSlice';

export const store = configureStore({
  reducer: {
    auth: authReducer,
    meta: metaReducer,
    dashboard: dashboardReducer,
    ui: uiReducer,
    notifications: notificationReducer,
    onboarding: onboardingReducer,
  },
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
