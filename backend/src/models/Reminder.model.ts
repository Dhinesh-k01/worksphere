import { Document, Schema, Types, model } from 'mongoose';

export type ReminderRecurrence = 'none' | 'daily' | 'weekly' | 'monthly';
export type ReminderStatus = 'pending' | 'sent' | 'snoozed' | 'cancelled';
export type ReminderEntityType =
  | 'general'
  | 'task'
  | 'ticket'
  | 'meeting'
  | 'reimbursement'
  | 'timesheet';

export interface IReminder extends Document {
  userId: Types.ObjectId;
  targetUserId: Types.ObjectId;
  title: string;
  message: string;
  remindAt: Date;
  recurrence: ReminderRecurrence;
  entityType: ReminderEntityType;
  entityId?: Types.ObjectId | null;
  actionUrl?: string;
  status: ReminderStatus;
  snoozedUntil?: Date | null;
  lastTriggeredAt?: Date | null;
  sentCount: number;
  createdAt: Date;
  updatedAt: Date;
}

const reminderSchema = new Schema<IReminder>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    targetUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    message: { type: String, trim: true, default: '', maxlength: 500 },
    remindAt: { type: Date, required: true },
    recurrence: {
      type: String,
      enum: ['none', 'daily', 'weekly', 'monthly'],
      default: 'none',
    },
    entityType: {
      type: String,
      enum: ['general', 'task', 'ticket', 'meeting', 'reimbursement', 'timesheet'],
      default: 'general',
    },
    entityId: { type: Schema.Types.ObjectId, default: null },
    actionUrl: { type: String, trim: true, default: '' },
    status: {
      type: String,
      enum: ['pending', 'sent', 'snoozed', 'cancelled'],
      default: 'pending',
    },
    snoozedUntil: { type: Date, default: null },
    lastTriggeredAt: { type: Date, default: null },
    sentCount: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true, collection: 'reminders' }
);

reminderSchema.index({ targetUserId: 1, status: 1, remindAt: 1 });
reminderSchema.index({ status: 1, remindAt: 1 });
reminderSchema.index({ status: 1, snoozedUntil: 1 });

export const Reminder = model<IReminder>('Reminder', reminderSchema);
