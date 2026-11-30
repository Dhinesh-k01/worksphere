import { Document, Schema, Types, model } from 'mongoose';

export type NotificationType =
  | 'task_assigned'
  | 'task_deadline'
  | 'leave_approved'
  | 'leave_rejected'
  | 'project_assigned'
  | 'system';

export interface INotification extends Document {
  recipientUserId: Types.ObjectId;
  title: string;
  message: string;
  type: NotificationType;
  entityType?: string;
  entityId?: Types.ObjectId;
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
      enum: [
        'task_assigned',
        'task_deadline',
        'leave_approved',
        'leave_rejected',
        'project_assigned',
        'system',
      ],
      default: 'system',
    },
    entityType: {
      type: String,
      trim: true,
    },
    entityId: {
      type: Schema.Types.ObjectId,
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

export const Notification = model<INotification>('Notification', notificationSchema);
