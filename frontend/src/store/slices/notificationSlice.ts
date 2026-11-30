import { createSlice, PayloadAction } from '@reduxjs/toolkit';

const SOUND_KEY = 'ws_notification_sound';

const readSoundPreference = (): boolean => {
  try {
    return localStorage.getItem(SOUND_KEY) !== 'off';
  } catch {
    return true;
  }
};

export interface CheckoutReminderState {
  notificationId?: string;
  dateKey: string;
  checkInAt?: string;
}

interface NotificationState {
  unreadCount: number;
  chatUnread: number;
  soundEnabled: boolean;
  checkoutReminder: CheckoutReminderState | null;
  /** Incremented when attendance changes in another tab/session. */
  attendanceVersion: number;
}

const initialState: NotificationState = {
  unreadCount: 0,
  chatUnread: 0,
  soundEnabled: readSoundPreference(),
  checkoutReminder: null,
  attendanceVersion: 0,
};

const notificationSlice = createSlice({
  name: 'notifications',
  initialState,
  reducers: {
    setUnreadCount(state, action: PayloadAction<number>) {
      state.unreadCount = Math.max(0, action.payload);
    },
    setChatUnread(state, action: PayloadAction<number>) {
      state.chatUnread = Math.max(0, action.payload);
    },
    incrementChatUnread(state) {
      state.chatUnread += 1;
    },
    setSoundEnabled(state, action: PayloadAction<boolean>) {
      state.soundEnabled = action.payload;
      try {
        localStorage.setItem(SOUND_KEY, action.payload ? 'on' : 'off');
      } catch {
        // storage unavailable (private mode)
      }
    },
    showCheckoutReminder(state, action: PayloadAction<CheckoutReminderState>) {
      state.checkoutReminder = action.payload;
    },
    dismissCheckoutReminder(state) {
      state.checkoutReminder = null;
    },
    bumpAttendanceVersion(state) {
      state.attendanceVersion += 1;
    },
    resetNotifications(state) {
      state.unreadCount = 0;
      state.chatUnread = 0;
      state.checkoutReminder = null;
    },
  },
});

export const {
  setUnreadCount,
  setChatUnread,
  incrementChatUnread,
  setSoundEnabled,
  showCheckoutReminder,
  dismissCheckoutReminder,
  bumpAttendanceVersion,
  resetNotifications,
} = notificationSlice.actions;
export default notificationSlice.reducer;
