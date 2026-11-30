import { Types } from 'mongoose';
import { Attendance, AttendanceReminder, CheckoutReminderType } from '../models/index.js';
import { emitToUser } from '../sockets/socket.js';
import { getOrgTimeParts, orgLocalToUtc, parseHHmm } from '../utils/orgTime.js';
import { accessService } from './access.service.js';
import { notificationService } from './notification.service.js';
import { AttendanceSettings, DEFAULT_ATTENDANCE_SETTINGS } from './settings.service.js';

const SCHEDULED_CHECKOUT_SLOTS: Array<{
  type: CheckoutReminderType;
  minutes: number;
  label: string;
}> = [
  { type: 'checkout_18', minutes: 18 * 60, label: '6:00 PM' },
  { type: 'checkout_19', minutes: 19 * 60, label: '7:00 PM' },
  { type: 'checkout_20', minutes: 20 * 60, label: '8:00 PM' },
];

/**
 * Checkout reminders. Eligible employees checked in on or before the reminder
 * time today (org timezone) and still have no checkout. By default, reminders
 * trigger at 6:00 PM, 7:00 PM, and 8:00 PM. A unique (employeeId, dateKey, type)
 * record makes every reminder idempotent across restarts and multiple instances.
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

    const useDefaultMultiSlots =
      settings.checkoutReminderTime === DEFAULT_ATTENDANCE_SETTINGS.checkoutReminderTime;

    const slotsToCheck = useDefaultMultiSlots
      ? SCHEDULED_CHECKOUT_SLOTS.filter((s) => parts.minutesOfDay >= s.minutes)
      : [{ type: 'checkout' as CheckoutReminderType, minutes: reminderMinutes, label: settings.checkoutReminderTime }];

    if (slotsToCheck.length === 0) return { sent: 0, skipped: 'not_due' };

    let totalSent = 0;
    for (const slot of slotsToCheck) {
      const reminderInstant = orgLocalToUtc(parts.dateKey, slot.minutes);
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
      if (open.length === 0) continue;

      const already = await AttendanceReminder.find(
        { dateKey: parts.dateKey, type: slot.type, employeeId: { $in: open.map((a) => a.employeeId) } },
        { employeeId: 1 }
      ).lean();
      const alreadySet = new Set(already.map((r) => String(r.employeeId)));
      const pending = open.filter((a) => !alreadySet.has(String(a.employeeId)));
      if (pending.length === 0) continue;

      const userMap = await accessService.employeeIdsToUserIds(pending.map((a) => String(a.employeeId)));

      for (const attendance of pending) {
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
            type: slot.type,
            sentAt: now,
          });
        } catch (err) {
          if ((err as { code?: number }).code === 11000) continue;
          throw err;
        }

        if (!userId) continue;
        const notification = await notificationService.notifyUser({
          recipientUserId: userId,
          title: `Checkout Reminder (${slot.label})`,
          message:
            'You are still marked as checked in. Please complete your attendance checkout and submit your EOD update.',
          type: 'checkout_reminder',
          entityType: 'Attendance',
          entityId: String(attendance._id),
          actionUrl: '/attendance?checkout=1',
          actionLabel: 'Check Out Now',
          metadata: {
            dateKey: parts.dateKey,
            slotType: slot.type,
            slotLabel: slot.label,
            attendanceId: String(attendance._id),
            checkInAt: attendance.checkInAt,
            playSound: true,
          },
          dedupeKey: `checkout-reminder:${String(attendance.employeeId)}:${parts.dateKey}:${slot.type}`,
        });

        await AttendanceReminder.updateOne(
          { _id: reminder._id },
          { $set: { notificationId: (notification as { _id?: unknown })?._id } }
        );
        emitToUser(userId, 'attendance:checkout_reminder', {
          notificationId: String((notification as { _id?: unknown })?._id ?? ''),
          dateKey: parts.dateKey,
          slotType: slot.type,
          slotLabel: slot.label,
          attendanceId: String(attendance._id),
          checkInAt: attendance.checkInAt,
        });
        totalSent += 1;
      }
    }

    return { sent: totalSent };
  }
}

export const attendanceReminderService = new AttendanceReminderService();
