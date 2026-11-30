import { INotification, Notification } from '../models/index.js';
import { PaginatedResult, PaginationOptions } from '../types/pagination.types.js';
import { BaseRepository } from './base.repository.js';

export class NotificationRepository extends BaseRepository<INotification> {
  constructor() {
    super(Notification);
  }

  async countUnread(recipientUserId: string): Promise<number> {
    return this.model.countDocuments({ recipientUserId, isRead: false }).exec();
  }

  async findPaginatedForUser(
    recipientUserId: string,
    pagination: PaginationOptions,
    unreadOnly?: boolean,
    type?: string
  ): Promise<PaginatedResult<Record<string, unknown>>> {
    const filter: Record<string, unknown> = { recipientUserId };
    if (unreadOnly) {
      filter.isRead = false;
    }
    if (type) {
      filter.type = type;
    }
    return this.findPaginated(filter, pagination);
  }

  async markAsRead(id: string, recipientUserId: string) {
    return this.model
      .findOneAndUpdate(
        { _id: id, recipientUserId },
        { $set: { isRead: true, readAt: new Date() } },
        { returnDocument: 'after' }
      )
      .lean()
      .exec();
  }

  async markAllAsRead(recipientUserId: string) {
    return this.model
      .updateMany(
        { recipientUserId, isRead: false },
        { $set: { isRead: true, readAt: new Date() } }
      )
      .exec();
  }
}

export const notificationRepository = new NotificationRepository();
