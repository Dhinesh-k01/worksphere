import { apiClient } from './api';
import { ApiEnvelope } from './healthService';

export interface InviteValidationResult {
  email: string;
  firstName: string;
  lastName: string;
  expiresAt: string;
}

export const invitationService = {
  async validateToken(token: string): Promise<InviteValidationResult> {
    const res = await apiClient.get<ApiEnvelope<InviteValidationResult>>(
      '/invitations/validate',
      { params: { token } }
    );
    return res.data.data;
  },

  async acceptInvite(token: string, password: string): Promise<{ email: string; status: string }> {
    const res = await apiClient.post<ApiEnvelope<{ email: string; status: string }>>(
      '/invitations/accept',
      { token, password }
    );
    return res.data.data;
  },

  async inviteEmployee(payload: { employeeId: string; roleId?: string; expiryHours?: number }) {
    const res = await apiClient.post<ApiEnvelope<{ userId: string; email: string; status: string }>>(
      '/invitations/employee',
      payload
    );
    return res.data.data;
  },

  async inviteClient(payload: {
    clientId: string;
    email: string;
    firstName: string;
    lastName?: string;
    expiryHours?: number;
  }) {
    const res = await apiClient.post<ApiEnvelope<{ userId: string; email: string; status: string }>>(
      '/invitations/client',
      payload
    );
    return res.data.data;
  },

  async resendInvite(userId: string, expiryHours = 48) {
    const res = await apiClient.post<ApiEnvelope<{ userId: string; email: string; status: string }>>(
      `/invitations/${userId}/resend`,
      { expiryHours }
    );
    return res.data.data;
  },

  async revokeInvite(userId: string, reason?: string) {
    const res = await apiClient.post<ApiEnvelope<{ userId: string; status: string }>>(
      `/invitations/${userId}/revoke`,
      { reason }
    );
    return res.data.data;
  },
};
