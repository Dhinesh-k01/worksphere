import { apiClient } from './api';
import { ApiEnvelope } from './healthService';
import { PaginationMeta } from './roleService';

export interface NotificationItem {
  _id: string;
  title: string;
  message: string;
  type: string;
  entityType?: string;
  entityId?: string;
  actionUrl?: string;
  actionLabel?: string;
  metadata?: Record<string, unknown>;
  isRead: boolean;
  readAt?: string;
  createdAt: string;
}

export interface AuditLogItem {
  _id: string;
  actorUserId?: {
    _id: string;
    firstName: string;
    lastName: string;
    email: string;
  };
  action: string;
  entityType: string;
  entityId?: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
  createdAt: string;
}

export const notificationService = {
  async list(params: {
    page?: number;
    limit?: number;
    unreadOnly?: 'true' | 'false';
    type?: string;
  }): Promise<{ items: NotificationItem[]; meta: PaginationMeta }> {
    const res = await apiClient.get<
      ApiEnvelope<NotificationItem[]> & { meta: PaginationMeta }
    >('/notifications', { params });
    return { items: res.data.data, meta: res.data.meta };
  },

  async getUnreadCount(): Promise<number> {
    const res = await apiClient.get<ApiEnvelope<{ unreadCount: number }>>(
      '/notifications/unread-count'
    );
    return res.data.data.unreadCount;
  },

  async markAsRead(id: string): Promise<NotificationItem> {
    const res = await apiClient.patch<ApiEnvelope<NotificationItem>>(
      `/notifications/${id}/read`
    );
    return res.data.data;
  },

  async markAllAsRead(): Promise<{ modifiedCount: number }> {
    const res = await apiClient.patch<ApiEnvelope<{ modifiedCount: number }>>(
      '/notifications/read-all'
    );
    return res.data.data;
  },
};

export const auditLogService = {
  async list(params: {
    page?: number;
    limit?: number;
    search?: string;
    entityType?: string;
    startDate?: string;
    endDate?: string;
  }): Promise<{ items: AuditLogItem[]; meta: PaginationMeta }> {
    const res = await apiClient.get<
      ApiEnvelope<AuditLogItem[]> & { meta: PaginationMeta }
    >('/audit-logs', { params });
    return { items: res.data.data, meta: res.data.meta };
  },
};
