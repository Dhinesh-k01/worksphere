import { Types } from 'mongoose';
import { Attendance, AttendanceReminder } from '../models/index.js';
import { emitToUser } from '../sockets/socket.js';
import { getOrgTimeParts, orgLocalToUtc, parseHHmm } from '../utils/orgTime.js';
import { accessService } from './access.service.js';
import { notificationService } from './notification.service.js';
import { AttendanceSettings } from './settings.service.js';

/**
 * Checkout reminders. Eligible employees checked in on or before the reminder
 * time today (org timezone) and still have no checkout. A unique
 * (employeeId, dateKey, type) record makes every reminder idempotent across
 * restarts, retries and multiple backend instances.
 */
export class AttendanceReminderService {
  async runCheckoutReminders(
    now: Date,
    settings: AttendanceSettings,
    options: { employeeIds?: string[] } = {}
  ) {
    if (!settings.checkoutReminderEnabled) return { sent: 0, skipped: 'disabled' };
    const parts = getOrgTimeParts(now);
    if (!settings.workingDays.includes(parts.weekday)) return { sent: 0, skipped: 'non_working_day' };
    const reminderMinutes = parseHHmm(settings.checkoutReminderTime);
    if (reminderMinutes === null || parts.minutesOfDay < reminderMinutes) {
      return { sent: 0, skipped: 'not_due' };
    }

    const reminderInstant = orgLocalToUtc(parts.dateKey, reminderMinutes);
    const open = await Attendance.find(
      {
        dateKey: parts.dateKey,
        checkOutAt: { $exists: false },
        checkInAt: { $lte: reminderInstant },
        ...(options.employeeIds
          ? { employeeId: { $in: options.employeeIds.map((id) => new Types.ObjectId(id)) } }
          : {}),
      },
      { employeeId: 1, checkInAt: 1, dateKey: 1 }
    ).lean();
    if (open.length === 0) return { sent: 0 };

    const already = await AttendanceReminder.find(
      { dateKey: parts.dateKey, type: 'checkout', employeeId: { $in: open.map((a) => a.employeeId) } },
      { employeeId: 1 }
    ).lean();
    const alreadySet = new Set(already.map((r) => String(r.employeeId)));
    const pending = open.filter((a) => !alreadySet.has(String(a.employeeId)));
    if (pending.length === 0) return { sent: 0 };

    const userMap = await accessService.employeeIdsToUserIds(pending.map((a) => String(a.employeeId)));
    let sent = 0;

    for (const attendance of pending) {
      // Re-check right before sending: the employee may have just checked out.
      const stillOpen = await Attendance.exists({ _id: attendance._id, checkOutAt: { $exists: false } });
      if (!stillOpen) continue;

      const userId = userMap.get(String(attendance.employeeId));
      let reminder;
      try {
        reminder = await AttendanceReminder.create({
          employeeId: attendance.employeeId,
          userId,
          attendanceId: attendance._id,
          dateKey: parts.dateKey,
          type: 'checkout',
          sentAt: now,
        });
      } catch (err) {
        if ((err as { code?: number }).code === 11000) continue; // another instance sent it
        throw err;
      }

      if (!userId) continue;
      const notification = await notificationService.notifyUser({
        recipientUserId: userId,
        title: 'Checkout Reminder',
        message:
          'You are still marked as checked in. Please complete your attendance checkout and submit your EOD update.',
        type: 'checkout_reminder',
        entityType: 'Attendance',
        entityId: String(attendance._id),
        actionUrl: '/attendance?checkout=1',
        actionLabel: 'Check Out Now',
        metadata: {
          dateKey: parts.dateKey,
          attendanceId: String(attendance._id),
          checkInAt: attendance.checkInAt,
          playSound: true,
        },
        dedupeKey: `checkout-reminder:${String(attendance.employeeId)}:${parts.dateKey}`,
      });

      await AttendanceReminder.updateOne(
        { _id: reminder._id },
        { $set: { notificationId: (notification as { _id?: unknown })?._id } }
      );
      emitToUser(userId, 'attendance:checkout_reminder', {
        notificationId: String((notification as { _id?: unknown })?._id ?? ''),
        dateKey: parts.dateKey,
        attendanceId: String(attendance._id),
        checkInAt: attendance.checkInAt,
      });
      sent += 1;
    }

    return { sent };
  }
}

export const attendanceReminderService = new AttendanceReminderService();
