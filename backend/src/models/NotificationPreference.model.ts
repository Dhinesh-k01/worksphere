import { Document, Schema, Types, model } from 'mongoose';
import { NOTIFICATION_TYPES, NotificationType } from './Notification.model.js';

export interface INotificationPreference extends Document {
  userId: Types.ObjectId;
  inAppEnabled: boolean;
  soundEnabled: boolean;
  emailDigestEnabled: boolean;
  mutedTypes: NotificationType[];
  quietHoursStart?: string;
  quietHoursEnd?: string;
  checkoutReminderEnabled: boolean;
  meetingReminderMinutes: number;
  createdAt: Date;
  updatedAt: Date;
}

const notificationPreferenceSchema = new Schema<INotificationPreference>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    inAppEnabled: { type: Boolean, default: true },
    soundEnabled: { type: Boolean, default: true },
    emailDigestEnabled: { type: Boolean, default: false },
    mutedTypes: [{ type: String, enum: NOTIFICATION_TYPES }],
    quietHoursStart: { type: String, trim: true, default: '' },
    quietHoursEnd: { type: String, trim: true, default: '' },
    checkoutReminderEnabled: { type: Boolean, default: true },
    meetingReminderMinutes: { type: Number, default: 15, min: 0, max: 120 },
  },
  { timestamps: true, collection: 'notification_preferences' }
);

export const NotificationPreference = model<INotificationPreference>(
  'NotificationPreference',
  notificationPreferenceSchema
);
