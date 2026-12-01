import { Types } from 'mongoose';
import {
  NotificationPreference,
  NotificationType,
  Reminder,
  ReminderRecurrence,
} from '../models/index.js';
import { auditLogRepository } from '../repositories/auditLog.repository.js';
import { AuthenticatedUser } from '../types/auth.types.js';
import { ApiError } from '../utils/ApiError.js';
import { getOrgTimeParts, parseHHmm } from '../utils/orgTime.js';
import { emitToUser } from '../sockets/socket.js';
import { notificationService } from './notification.service.js';

export const computeNextRecurrenceDate = (
  current: Date,
  recurrence: ReminderRecurrence
): Date | null => {
  if (recurrence === 'none') return null;
  const next = new Date(current.getTime());
  if (recurrence === 'daily') {
    next.setUTCDate(next.getUTCDate() + 1);
    return next;
  }
  if (recurrence === 'weekly') {
    next.setUTCDate(next.getUTCDate() + 7);
    return next;
  }
  if (recurrence === 'monthly') {
    next.setUTCMonth(next.getUTCMonth() + 1);
    return next;
  }
  return null;
};

export const isInQuietHours = (
  now: Date,
  quietHoursStart?: string,
  quietHoursEnd?: string
): boolean => {
  if (!quietHoursStart || !quietHoursEnd) return false;
  const start = parseHHmm(quietHoursStart);
  const end = parseHHmm(quietHoursEnd);
  if (start === null || end === null || start === end) return false;

  const { minutesOfDay } = getOrgTimeParts(now);
  if (start < end) {
    return minutesOfDay >= start && minutesOfDay < end;
  }
  // Overnight quiet hours (e.g. 22:00 to 07:00)
  return minutesOfDay >= start || minutesOfDay < end;
};

export class ReminderService {
  async listForUser(
    userId: string,
    query: { page?: number; limit?: number; status?: string }
  ) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
    const filter: Record<string, unknown> = { targetUserId: userId };
    if (query.status) filter.status = query.status;

    const [items, total] = await Promise.all([
      Reminder.find(filter)
        .sort({ remindAt: 1, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate('userId', 'firstName lastName email')
        .lean(),
      Reminder.countDocuments(filter),
    ]);

    const totalPages = Math.max(1, Math.ceil(total / limit));
    return {
      items,
      meta: {
        page,
        limit,
        totalItems: total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1,
      },
    };
  }

  async create(
    payload: {
      title: string;
      message?: string;
      remindAt: Date;
      recurrence?: ReminderRecurrence;
      entityType?: 'general' | 'task' | 'ticket' | 'meeting' | 'reimbursement' | 'timesheet';
      entityId?: string | null;
      actionUrl?: string;
      targetUserId?: string;
    },
    actor: AuthenticatedUser,
    canAssignOthers: boolean
  ) {
    const targetUserId =
      payload.targetUserId && canAssignOthers ? payload.targetUserId : actor.userId;

    const created = await Reminder.create({
      userId: actor.userId,
      targetUserId,
      title: payload.title,
      message: payload.message || '',
      remindAt: payload.remindAt,
      recurrence: payload.recurrence || 'none',
      entityType: payload.entityType || 'general',
      entityId: payload.entityId || null,
      actionUrl: payload.actionUrl || '',
      status: 'pending',
    });

    await auditLogRepository.create({
      actorUserId: new Types.ObjectId(actor.userId),
      action: 'reminder.create',
      entityType: 'reminder',
      entityId: created._id as Types.ObjectId,
      metadata: { targetUserId, remindAt: payload.remindAt, recurrence: created.recurrence },
    });

    return created;
  }

  async snooze(id: string, minutes: number, actor: AuthenticatedUser) {
    const reminder = await Reminder.findOne({ _id: id, targetUserId: actor.userId });
    if (!reminder) throw new ApiError(404, 'Reminder not found');
    if (reminder.status === 'cancelled') {
      throw new ApiError(400, 'Cancelled reminders cannot be snoozed');
    }

    const snoozedUntil = new Date(Date.now() + minutes * 60_000);
    reminder.status = 'snoozed';
    reminder.snoozedUntil = snoozedUntil;
    reminder.remindAt = snoozedUntil;
    await reminder.save();

    return reminder;
  }

  async cancel(id: string, actor: AuthenticatedUser) {
    const reminder = await Reminder.findOne({
      _id: id,
      $or: [{ targetUserId: actor.userId }, { userId: actor.userId }],
    });
    if (!reminder) throw new ApiError(404, 'Reminder not found');
    reminder.status = 'cancelled';
    await reminder.save();
    return reminder;
  }

  async getPreferences(userId: string) {
    const pref = await NotificationPreference.findOne({ userId }).lean();
    if (pref) return pref;
    return {
      userId,
      inAppEnabled: true,
      soundEnabled: true,
      emailDigestEnabled: false,
      mutedTypes: [] as NotificationType[],
      quietHoursStart: '',
      quietHoursEnd: '',
      checkoutReminderEnabled: true,
      meetingReminderMinutes: 15,
    };
  }

  async updatePreferences(
    userId: string,
    payload: {
      inAppEnabled?: boolean;
      soundEnabled?: boolean;
      emailDigestEnabled?: boolean;
      mutedTypes?: NotificationType[];
      quietHoursStart?: string;
      quietHoursEnd?: string;
      checkoutReminderEnabled?: boolean;
      meetingReminderMinutes?: number;
    }
  ) {
    return NotificationPreference.findOneAndUpdate(
      { userId },
      { $set: { ...payload, userId } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    ).lean();
  }

  async processDueReminders(now = new Date()) {
    const dueReminders = await Reminder.find({
      $or: [
        { status: 'pending', remindAt: { $lte: now } },
        { status: 'snoozed', snoozedUntil: { $lte: now } },
      ],
    }).limit(100);

    if (dueReminders.length === 0) return { processed: 0 };

    let processed = 0;
    for (const reminder of dueReminders) {
      const pref = await NotificationPreference.findOne({
        userId: reminder.targetUserId,
      }).lean();

      const muted = new Set(pref?.mutedTypes || []);
      const quiet = isInQuietHours(now, pref?.quietHoursStart, pref?.quietHoursEnd);

      if (quiet) {
        // Defer quietly until the next tick after quiet hours end
        continue;
      }

      if (pref?.inAppEnabled !== false && !muted.has('reminder')) {
        const triggerKey = Math.floor(now.getTime() / 60_000);
        await notificationService.notifyUser({
          recipientUserId: String(reminder.targetUserId),
          title: `Reminder: ${reminder.title}`,
          message: reminder.message || reminder.title,
          type: 'reminder',
          entityType: reminder.entityType,
          entityId: reminder.entityId ? String(reminder.entityId) : undefined,
          actionUrl: reminder.actionUrl || '/notifications',
          actionLabel: 'View',
          dedupeKey: `reminder:${String(reminder._id)}:${reminder.sentCount}:${triggerKey}`,
        });
        emitToUser(String(reminder.targetUserId), 'reminder:due', {
          _id: String(reminder._id),
          title: reminder.title,
          message: reminder.message,
          actionUrl: reminder.actionUrl,
          remindAt: reminder.remindAt,
        });
      }

      const nextDate = computeNextRecurrenceDate(reminder.remindAt, reminder.recurrence);
      reminder.lastTriggeredAt = now;
      reminder.sentCount += 1;
      reminder.snoozedUntil = null;

      if (nextDate) {
        reminder.remindAt = nextDate;
        reminder.status = 'pending';
      } else {
        reminder.status = 'sent';
      }

      await reminder.save();
      processed += 1;
    }

    return { processed };
  }
}

export const reminderService = new ReminderService();
