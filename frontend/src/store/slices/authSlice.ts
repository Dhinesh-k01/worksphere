import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { authService } from '../../services/authService';
import { AuthUser, LoginInput, RegisterInput } from '../../types/auth.types';

interface AuthState {
  user: AuthUser | null;
  isLoading: boolean;
}

const initialState: AuthState = {
  user: null,
  isLoading: true,
};

export const bootstrapAuth = createAsyncThunk('auth/bootstrap', async () => {
  const session = await authService.refreshSession();
  return session?.user ?? null;
});

export const loginUser = createAsyncThunk(
  'auth/login',
  async (input: LoginInput) => {
    const session = await authService.login(input);
    return session.user;
  }
);

export const registerUser = createAsyncThunk(
  'auth/register',
  async (input: RegisterInput) => {
    const session = await authService.register(input);
    return session.user;
  }
);

export const logoutUser = createAsyncThunk('auth/logout', async () => {
  await authService.logout();
});

export const updateProfileUser = createAsyncThunk(
  'auth/updateProfile',
  async (input: { firstName: string; lastName: string }) => {
    return authService.updateProfile(input);
  }
);

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    clearAuth(state) {
      state.user = null;
      state.isLoading = false;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(bootstrapAuth.pending, (state) => {
        state.isLoading = true;
      })
      .addCase(bootstrapAuth.fulfilled, (state, action) => {
        state.user = action.payload;
        state.isLoading = false;
      })
      .addCase(bootstrapAuth.rejected, (state) => {
        state.user = null;
        state.isLoading = false;
      })
      .addCase(loginUser.fulfilled, (state, action) => {
        state.user = action.payload;
        state.isLoading = false;
      })
      .addCase(registerUser.fulfilled, (state, action) => {
        state.user = action.payload;
        state.isLoading = false;
      })
      .addCase(logoutUser.fulfilled, (state) => {
        state.user = null;
      })
      .addCase(logoutUser.rejected, (state) => {
        state.user = null;
      })
      .addCase(updateProfileUser.fulfilled, (state, action) => {
        state.user = action.payload;
      });
  },
});

export const { clearAuth } = authSlice.actions;
export default authSlice.reducer;
