import { ClientSession } from 'mongoose';
import { Notification, NotificationType } from '../models/index.js';
import { notificationRepository } from '../repositories/notification.repository.js';
import { emitToUser } from '../sockets/socket.js';
import { PaginationOptions } from '../types/pagination.types.js';
import { ApiError } from '../utils/ApiError.js';

export interface NotificationInput {
  recipientUserId: string;
  title: string;
  message: string;
  type: NotificationType;
  entityType?: string;
  entityId?: string;
  actionUrl?: string;
  actionLabel?: string;
  metadata?: Record<string, unknown>;
  /** When set, the same logical notification is persisted at most once. */
  dedupeKey?: string;
}

const isDuplicateKeyError = (err: unknown): boolean =>
  typeof err === 'object' && err !== null && (err as { code?: number }).code === 11000;

export class NotificationService {
  async listForUser(
    userId: string,
    pagination: PaginationOptions,
    unreadOnly?: boolean,
    type?: string
  ) {
    return notificationRepository.findPaginatedForUser(userId, pagination, unreadOnly, type);
  }

  async getUnreadCount(userId: string): Promise<number> {
    return notificationRepository.countUnread(userId);
  }

  async markAsRead(notificationId: string, userId: string) {
    const updated = await notificationRepository.markAsRead(notificationId, userId);
    if (!updated) {
      throw new ApiError(404, 'Notification not found');
    }
    await this.emitUnreadCount(userId);
    return updated;
  }

  async markAllAsRead(userId: string) {
    const result = await notificationRepository.markAllAsRead(userId);
    emitToUser(userId, 'notification:count', { unreadCount: 0 });
    return { modifiedCount: result.modifiedCount };
  }

  async emitUnreadCount(userId: string) {
    const unreadCount = await this.getUnreadCount(userId);
    emitToUser(userId, 'notification:count', { unreadCount });
  }

  private toDoc(input: NotificationInput) {
    return {
      recipientUserId: input.recipientUserId,
      title: input.title,
      message: input.message,
      type: input.type,
      entityType: input.entityType,
      entityId: input.entityId,
      actionUrl: input.actionUrl,
      actionLabel: input.actionLabel,
      metadata: input.metadata,
      dedupeKey: input.dedupeKey,
      isRead: false,
    };
  }

  /**
   * Persists notifications inside an existing transaction. Socket delivery must
   * happen only after commit, via emitCreated().
   */
  async createInSession(inputs: NotificationInput[], session: ClientSession) {
    if (inputs.length === 0) return [];
    return Notification.create(inputs.map((i) => this.toDoc(i)), { session, ordered: true });
  }

  /** Real-time delivery for already-persisted notifications (call after commit). */
  async emitCreated(docs: Array<{ recipientUserId: unknown; toObject?: () => unknown }>) {
    const recipients = new Set<string>();
    for (const doc of docs) {
      const recipient = String(doc.recipientUserId);
      recipients.add(recipient);
      emitToUser(recipient, 'notification:new', doc.toObject ? doc.toObject() : doc);
    }
    await Promise.all(Array.from(recipients).map((r) => this.emitUnreadCount(r)));
  }

  /**
   * Persists one notification and delivers it in real time. Idempotent when a
   * dedupeKey is supplied: duplicates are neither stored nor re-emitted.
   */
  async notifyUser(input: NotificationInput) {
    let created;
    try {
      created = await Notification.create(this.toDoc(input));
    } catch (err) {
      if (input.dedupeKey && isDuplicateKeyError(err)) {
        return Notification.findOne({ dedupeKey: input.dedupeKey }).lean();
      }
      throw err;
    }
    await this.emitCreated([created]);
    return created.toObject();
  }

  async notifyMany(inputs: NotificationInput[]) {
    const results = [];
    for (const input of inputs) {
      results.push(await this.notifyUser(input));
    }
    return results;
  }
}

export const notificationService = new NotificationService();
