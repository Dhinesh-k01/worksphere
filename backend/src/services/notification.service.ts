import { NotificationType } from '../models/index.js';
import { notificationRepository } from '../repositories/notification.repository.js';
import { emitToUser } from '../sockets/socket.js';
import { PaginationOptions } from '../types/pagination.types.js';
import { ApiError } from '../utils/ApiError.js';

export class NotificationService {
  async listForUser(
    userId: string,
    pagination: PaginationOptions,
    unreadOnly?: boolean
  ) {
    return notificationRepository.findPaginatedForUser(userId, pagination, unreadOnly);
  }

  async getUnreadCount(userId: string): Promise<number> {
    return notificationRepository.countUnread(userId);
  }

  async markAsRead(notificationId: string, userId: string) {
    const updated = await notificationRepository.markAsRead(notificationId, userId);
    if (!updated) {
      throw new ApiError(404, 'Notification not found');
    }
    const unreadCount = await this.getUnreadCount(userId);
    emitToUser(userId, 'notification:count', { unreadCount });
    return updated;
  }

  async markAllAsRead(userId: string) {
    const result = await notificationRepository.markAllAsRead(userId);
    emitToUser(userId, 'notification:count', { unreadCount: 0 });
    return { modifiedCount: result.modifiedCount };
  }

  async notifyUser(input: {
    recipientUserId: string;
    title: string;
    message: string;
    type: NotificationType;
    entityType?: string;
    entityId?: string;
  }) {
    const created = await notificationRepository.create({
      recipientUserId: input.recipientUserId as unknown as never,
      title: input.title,
      message: input.message,
      type: input.type,
      entityType: input.entityType,
      entityId: input.entityId as unknown as never,
      isRead: false,
    });
    const unreadCount = await this.getUnreadCount(input.recipientUserId);
    emitToUser(input.recipientUserId, 'notification:new', created);
    emitToUser(input.recipientUserId, 'notification:count', { unreadCount });
    return created;
  }
}

export const notificationService = new NotificationService();
