import { Document, Schema, Types, model } from 'mongoose';

export type NotificationType =
  | 'task_assigned'
  | 'task_deadline'
  | 'leave_approved'
  | 'leave_rejected'
  | 'project_assigned'
  | 'task_status_changed'
  | 'leave_submitted'
  | 'leave_cancelled'
  | 'chat_message'
  | 'eod_report'
  | 'checkout_reminder'
  | 'reminder'
  | 'ticket_update'
  | 'meeting_reminder'
  | 'reimbursement_update'
  | 'timesheet_reminder'
  | 'system';

export const NOTIFICATION_TYPES: NotificationType[] = [
  'task_assigned',
  'task_deadline',
  'leave_approved',
  'leave_rejected',
  'project_assigned',
  'task_status_changed',
  'leave_submitted',
  'leave_cancelled',
  'chat_message',
  'eod_report',
  'checkout_reminder',
  'reminder',
  'ticket_update',
  'meeting_reminder',
  'reimbursement_update',
  'timesheet_reminder',
  'system',
];

export interface INotification extends Document {
  recipientUserId: Types.ObjectId;
  title: string;
  message: string;
  type: NotificationType;
  entityType?: string;
  entityId?: Types.ObjectId;
  /** In-app route opened when the notification is clicked, e.g. /tasks/:id. */
  actionUrl?: string;
  actionLabel?: string;
  metadata?: Record<string, unknown>;
  /** Idempotency key: the same logical notification is never stored twice. */
  dedupeKey?: string;
  isRead: boolean;
  readAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const notificationSchema = new Schema<INotification>(
  {
    recipientUserId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    message: {
      type: String,
      required: true,
      trim: true,
    },
    type: {
      type: String,
      enum: NOTIFICATION_TYPES,
      default: 'system',
    },
    entityType: {
      type: String,
      trim: true,
    },
    entityId: {
      type: Schema.Types.ObjectId,
    },
    actionUrl: {
      type: String,
      trim: true,
      maxlength: 300,
    },
    actionLabel: {
      type: String,
      trim: true,
      maxlength: 40,
    },
    metadata: {
      type: Schema.Types.Mixed,
      default: undefined,
    },
    dedupeKey: {
      type: String,
      trim: true,
    },
    isRead: {
      type: Boolean,
      default: false,
    },
    readAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
    collection: 'notifications',
  }
);

notificationSchema.index({ recipientUserId: 1, isRead: 1, createdAt: -1 });
notificationSchema.index({ recipientUserId: 1, createdAt: -1 });
notificationSchema.index(
  { dedupeKey: 1 },
  { unique: true, partialFilterExpression: { dedupeKey: { $type: 'string' } } }
);
// Notifications are retained for 180 days.
notificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 180 * 24 * 60 * 60 });

export const Notification = model<INotification>('Notification', notificationSchema);
