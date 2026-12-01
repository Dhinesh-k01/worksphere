import { apiClient } from './api';
import { ApiEnvelope } from './healthService';
import { PaginationMeta } from './roleService';

export type ReminderRecurrence = 'none' | 'daily' | 'weekly' | 'monthly';
export type ReminderStatus = 'pending' | 'sent' | 'snoozed' | 'cancelled';
export type ReminderEntityType =
  | 'general'
  | 'task'
  | 'ticket'
  | 'meeting'
  | 'reimbursement'
  | 'timesheet';

export interface ReminderItem {
  _id: string;
  userId?: { _id: string; firstName: string; lastName: string; email: string } | string;
  targetUserId: string;
  title: string;
  message: string;
  remindAt: string;
  recurrence: ReminderRecurrence;
  entityType: ReminderEntityType;
  entityId?: string | null;
  actionUrl?: string;
  status: ReminderStatus;
  snoozedUntil?: string | null;
  lastTriggeredAt?: string | null;
  sentCount: number;
  createdAt: string;
}

export interface NotificationPreferenceItem {
  userId: string;
  inAppEnabled: boolean;
  soundEnabled: boolean;
  emailDigestEnabled: boolean;
  mutedTypes: string[];
  quietHoursStart: string;
  quietHoursEnd: string;
  checkoutReminderEnabled: boolean;
  meetingReminderMinutes: number;
}

export const reminderService = {
  async list(params: {
    page?: number;
    limit?: number;
    status?: ReminderStatus | '';
  }): Promise<{ items: ReminderItem[]; meta: PaginationMeta }> {
    const cleanParams = Object.fromEntries(
      Object.entries(params).filter(([, v]) => v !== '' && v !== undefined)
    );
    const res = await apiClient.get<ApiEnvelope<ReminderItem[]> & { meta: PaginationMeta }>(
      '/reminders',
      { params: cleanParams }
    );
    return { items: res.data.data, meta: res.data.meta };
  },

  async create(payload: {
    title: string;
    message?: string;
    remindAt: string;
    recurrence?: ReminderRecurrence;
    entityType?: ReminderEntityType;
    actionUrl?: string;
  }): Promise<ReminderItem> {
    const res = await apiClient.post<ApiEnvelope<ReminderItem>>('/reminders', payload);
    return res.data.data;
  },

  async snooze(id: string, minutes: number): Promise<ReminderItem> {
    const res = await apiClient.post<ApiEnvelope<ReminderItem>>(`/reminders/${id}/snooze`, {
      minutes,
    });
    return res.data.data;
  },

  async cancel(id: string): Promise<ReminderItem> {
    const res = await apiClient.post<ApiEnvelope<ReminderItem>>(`/reminders/${id}/cancel`);
    return res.data.data;
  },

  async getPreferences(): Promise<NotificationPreferenceItem> {
    const res = await apiClient.get<ApiEnvelope<NotificationPreferenceItem>>(
      '/reminders/preferences'
    );
    return res.data.data;
  },

  async updatePreferences(
    payload: Partial<Omit<NotificationPreferenceItem, 'userId'>>
  ): Promise<NotificationPreferenceItem> {
    const res = await apiClient.put<ApiEnvelope<NotificationPreferenceItem>>(
      '/reminders/preferences',
      payload
    );
    return res.data.data;
  },
};
