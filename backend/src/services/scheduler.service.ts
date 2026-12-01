import { env } from '../config/env.js';
import { dispatchEodReport } from '../jobs/dispatcher.js';
import { ensureSchedulerTick, isQueueAvailable } from '../jobs/queues.js';
import { Attendance, EodReport } from '../models/index.js';
import { getOrgTimeParts, parseHHmm, shiftDateKey } from '../utils/orgTime.js';
import { attendanceReminderService } from './attendanceReminder.service.js';
import { eodService, MAX_EOD_ATTEMPTS } from './eod.service.js';
import { leaveAccrualService } from './leaveAccrual.service.js';
import { reminderService } from './reminder.service.js';
import { AttendanceSettings, settingsService } from './settings.service.js';

/**
 * Daily automation driven by a minute tick:
 *  1. checkout reminders at the configured time (default 20:30 Asia/Kolkata),
 *  2. automatic EOD reports for employees who never checked out,
 *  3. recovery of queued/failed EOD deliveries (retry after restarts).
 * Every step is idempotent, so running the tick on several instances, after a
 * restart or late is safe.
 */
export class SchedulerService {
  private running = false;

  async tick(now = new Date()) {
    if (this.running) return { skipped: 'tick_in_progress' };
    this.running = true;
    try {
      const settings = await settingsService.getAttendanceSettings();
      const reminders = await attendanceReminderService.runCheckoutReminders(now, settings);
      const autoEod = await this.runEodAutoGeneration(now, settings);
      const recovered = await this.recoverEodReports(now);
      const accrual = await this.runMonthlyAccrualIfDue(now);
      const dueReminders = await reminderService.processDueReminders(now);
      return { reminders, autoEod, recovered, accrual, dueReminders };
    } finally {
      this.running = false;
    }
  }

  private lastAccrualDateKey = '';

  async runMonthlyAccrualIfDue(now: Date) {
    const parts = getOrgTimeParts(now);
    if (this.lastAccrualDateKey === parts.dateKey) return { skipped: 'already_checked_today' };
    const leaveYearSettings = await settingsService.getLeaveYearSettings();
    const dayOfMonth = Number(parts.dateKey.slice(8, 10));
    if (dayOfMonth < leaveYearSettings.accrualDayOfMonth) {
      this.lastAccrualDateKey = parts.dateKey;
      return { skipped: 'before_accrual_day' };
    }
    const year = Number(parts.dateKey.slice(0, 4));
    const month = Number(parts.dateKey.slice(5, 7));
    const res = await leaveAccrualService.runAccrual({ year, month });
    this.lastAccrualDateKey = parts.dateKey;
    return res;
  }

  async runEodAutoGeneration(now: Date, settings: AttendanceSettings) {
    if (!settings.eodAutoGenerate) return { created: 0 };
    const parts = getOrgTimeParts(now);
    const autoMinutes = parseHHmm(settings.eodAutoGenerateTime);
    if (autoMinutes === null) return { created: 0 };

    // Yesterday is always due (catch-up after downtime); today once the time passes.
    const dateKeys = [shiftDateKey(parts.dateKey, -1)];
    if (parts.minutesOfDay >= autoMinutes && settings.workingDays.includes(parts.weekday)) {
      dateKeys.push(parts.dateKey);
    }

    let created = 0;
    for (const dateKey of dateKeys) {
      const open = await Attendance.find(
        { dateKey, checkOutAt: { $exists: false } },
        { employeeId: 1, dateKey: 1 }
      ).lean();
      if (open.length === 0) continue;
      const existing = await EodReport.find(
        { dateKey, employeeId: { $in: open.map((a) => a.employeeId) } },
        { employeeId: 1 }
      ).lean();
      const has = new Set(existing.map((r) => String(r.employeeId)));
      for (const attendance of open) {
        if (has.has(String(attendance.employeeId))) continue;
        const report = await eodService.createScheduled(attendance);
        if (report) {
          created += 1;
          await dispatchEodReport(String(report._id));
        }
      }
    }
    return { created };
  }

  async recoverEodReports(now: Date) {
    const stale = new Date(now.getTime() - 2 * 60 * 1000);
    const stuck = new Date(now.getTime() - 10 * 60 * 1000);
    const reports = await EodReport.find(
      {
        attempts: { $lt: MAX_EOD_ATTEMPTS },
        $or: [
          { status: { $in: ['queued', 'failed'] }, updatedAt: { $lt: stale } },
          { status: 'processing', updatedAt: { $lt: stuck } },
        ],
      },
      { _id: 1, attempts: 1 }
    )
      .limit(25)
      .lean();
    for (const r of reports) {
      await dispatchEodReport(String(r._id), r.attempts);
    }
    return { redispatched: reports.length };
  }
}

export const schedulerService = new SchedulerService();

let interval: NodeJS.Timeout | null = null;
let startupTimer: NodeJS.Timeout | null = null;

export const startScheduler = async () => {
  if (!env.schedulerEnabled) {
    console.log('[Scheduler] Disabled via SCHEDULER_ENABLED=false.');
    return;
  }
  if (isQueueAvailable()) {
    try {
      await ensureSchedulerTick();
      console.log('[Scheduler] BullMQ minute tick registered (reminders & EOD automation).');
      return;
    } catch (err) {
      console.warn('[Scheduler] BullMQ unavailable, using in-process ticker:', (err as Error).message);
    }
  }
  const run = () =>
    void schedulerService.tick().catch((err) => console.error('[Scheduler] Tick failed:', err));
  interval = setInterval(run, 60_000);
  // Catch up shortly after startup (e.g. restart after 20:30 IST).
  startupTimer = setTimeout(run, 5_000);
  console.log(`[Scheduler] In-process minute ticker started (timezone ${env.orgTimezone}).`);
};

export const stopScheduler = () => {
  if (interval) clearInterval(interval);
  if (startupTimer) clearTimeout(startupTimer);
  interval = null;
  startupTimer = null;
};
