import { apiClient, setAccessToken } from './api';
import {
  AuthSessionData,
  AuthUser,
  LoginInput,
  RegisterInput,
} from '../types/auth.types';
import { ApiEnvelope } from './healthService';

export const authService = {
  async register(input: RegisterInput): Promise<AuthSessionData> {
    const res = await apiClient.post<ApiEnvelope<AuthSessionData>>('/auth/register', input);
    setAccessToken(res.data.data.accessToken);
    return res.data.data;
  },

  async login(input: LoginInput): Promise<AuthSessionData> {
    const res = await apiClient.post<ApiEnvelope<AuthSessionData>>('/auth/login', input);
    setAccessToken(res.data.data.accessToken);
    return res.data.data;
  },

  async refreshSession(): Promise<AuthSessionData | null> {
    try {
      const res = await apiClient.post<ApiEnvelope<AuthSessionData>>('/auth/refresh');
      setAccessToken(res.data.data.accessToken);
      return res.data.data;
    } catch {
      setAccessToken(null);
      return null;
    }
  },

  async logout(): Promise<void> {
    try {
      await apiClient.post('/auth/logout');
    } finally {
      setAccessToken(null);
    }
  },

  async getMe(): Promise<AuthUser> {
    const res = await apiClient.get<ApiEnvelope<AuthUser>>('/auth/me');
    return res.data.data;
  },

  async forgotPassword(email: string): Promise<{ message: string; resetToken?: string }> {
    const res = await apiClient.post<
      ApiEnvelope<{ message: string; resetToken?: string }>
    >('/auth/forgot-password', { email });
    return res.data.data;
  },

  async resetPassword(token: string, password: string): Promise<void> {
    await apiClient.post('/auth/reset-password', { token, password });
  },

  async updateProfile(input: { firstName: string; lastName: string }): Promise<AuthUser> {
    const res = await apiClient.patch<ApiEnvelope<AuthUser>>('/auth/profile', input);
    return res.data.data;
  },

  async changePassword(input: {
    currentPassword: string;
    newPassword: string;
  }): Promise<void> {
    await apiClient.post('/auth/change-password', input);
  },
};
