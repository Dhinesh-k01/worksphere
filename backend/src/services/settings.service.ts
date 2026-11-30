import { env } from '../config/env.js';
import { AppSetting, AuditLog, ConfigurationAuditLog } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { parseHHmm } from '../utils/orgTime.js';
import { RequestMeta } from './auth.service.js';

export interface AttendanceSettings {
  /** Send the daily checkout reminder to employees still checked in. */
  checkoutReminderEnabled: boolean;
  /** Org-local HH:mm time of the checkout reminder (default 18:00 IST). */
  checkoutReminderTime: string;
  /** Weekdays (0 = Sunday) on which reminders and EOD automation run. */
  workingDays: number[];
  /** When true, checkout requires the employee's EOD work summary. */
  eodRequiredOnCheckout: boolean;
  /** When true, an EOD report is generated automatically for employees who never check out. */
  eodAutoGenerate: boolean;
  /** Org-local HH:mm time of the automatic EOD generation (must be after the reminder). */
  eodAutoGenerateTime: string;
  /** Official check-in time in HH:mm (default 09:30). */
  officialCheckInTime: string;
  /** Official check-out time in HH:mm (default 18:30). */
  officialCheckOutTime: string;
  /** Grace period in minutes before marking late (default 15). */
  gracePeriodMinutes: number;
  /** Half-day working threshold in minutes (default 240). */
  halfDayThresholdMinutes: number;
  /** Minimum full-day working hours (default 8). */
  minWorkingHours: number;
  /** Overtime threshold in minutes (default 540). */
  overtimeThresholdMinutes: number;
  /** Break duration in minutes (default 60). */
  breakDurationMinutes: number;
  /** Attendance timezone (default Asia/Kolkata). */
  timezone: string;
  weekendAttendancePolicy: 'off' | 'optional' | 'overtime';
  holidayAttendancePolicy: 'off' | 'optional' | 'overtime';
}

export type WeekdayScheduleStatus = 'working' | 'half_day' | 'weekly_off';

export interface WorkingDayConfig {
  weekday: number;
  label: string;
  status: WeekdayScheduleStatus;
  workingHours: number;
}

export interface LeaveYearSettings {
  currentYear: number;
  startMonth: number; // 1-12
  startDay: number; // 1-31
  accrualDayOfMonth: number; // 1-28
  prorationForNewJoiners: boolean;
  deductLeaveOnHoliday: boolean;
}

export const DEFAULT_ATTENDANCE_SETTINGS: AttendanceSettings = {
  checkoutReminderEnabled: true,
  checkoutReminderTime: '18:00',
  workingDays: [0, 1, 2, 3, 4, 5, 6],
  eodRequiredOnCheckout: false,
  eodAutoGenerate: true,
  eodAutoGenerateTime: '23:30',
  officialCheckInTime: '09:30',
  officialCheckOutTime: '18:30',
  gracePeriodMinutes: 0,
  halfDayThresholdMinutes: 240,
  minWorkingHours: 8,
  overtimeThresholdMinutes: 540,
  breakDurationMinutes: 60,
  timezone: env.orgTimezone || 'Asia/Kolkata',
  weekendAttendancePolicy: 'off',
  holidayAttendancePolicy: 'off',
};

const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export const DEFAULT_WORKING_DAYS_SCHEDULE: WorkingDayConfig[] = WEEKDAY_NAMES.map((label, weekday) => ({
  weekday,
  label,
  status: weekday === 0 ? 'weekly_off' : 'working',
  workingHours: weekday === 0 ? 0 : 8,
}));

export const DEFAULT_LEAVE_YEAR_SETTINGS: LeaveYearSettings = {
  currentYear: new Date().getUTCFullYear(),
  startMonth: 1,
  startDay: 1,
  accrualDayOfMonth: 1,
  prorationForNewJoiners: true,
  deductLeaveOnHoliday: false,
};

const SETTINGS_KEY = 'attendance';
const CACHE_TTL_MS = 30_000;

let cache: { value: AttendanceSettings; expiresAt: number } | null = null;

export class SettingsService {
  async getAttendanceSettings(): Promise<AttendanceSettings> {
    if (cache && cache.expiresAt > Date.now()) return cache.value;
    const doc = await AppSetting.findOne({ key: SETTINGS_KEY }).lean();
    const value = { ...DEFAULT_ATTENDANCE_SETTINGS, ...((doc?.value ?? {}) as Partial<AttendanceSettings>) };
    cache = { value, expiresAt: Date.now() + CACHE_TTL_MS };
    return value;
  }

  async getPublicAttendanceSettings() {
    const settings = await this.getAttendanceSettings();
    return { ...settings, timezone: env.orgTimezone };
  }

  async updateAttendanceSettings(
    patch: Partial<AttendanceSettings>,
    actorUserId: string,
    meta: RequestMeta
  ) {
    const current = await this.getAttendanceSettings();
    const next: AttendanceSettings = { ...current, ...patch };

    const reminder = parseHHmm(next.checkoutReminderTime);
    const auto = parseHHmm(next.eodAutoGenerateTime);
    if (reminder === null || auto === null) {
      throw new ApiError(400, 'Times must use the HH:mm 24-hour format');
    }
    if (next.eodAutoGenerate && auto <= reminder) {
      throw new ApiError(
        400,
        'Automatic EOD generation must be scheduled after the checkout reminder'
      );
    }
    next.workingDays = Array.from(new Set(next.workingDays)).sort();
    if (next.workingDays.length === 0) {
      throw new ApiError(400, 'Select at least one working day');
    }

    await AppSetting.findOneAndUpdate(
      { key: SETTINGS_KEY },
      { $set: { value: next, updatedByUserId: actorUserId } },
      { upsert: true }
    );
    await Promise.all([
      AuditLog.create({
        actorUserId,
        action: 'settings.attendance_update',
        entityType: 'AppSetting',
        metadata: { before: current, after: next },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      }),
      ConfigurationAuditLog.create({
        configType: 'attendance_policy',
        action: 'attendance_policy.updated',
        previousValues: current as unknown as Record<string, unknown>,
        newValues: next as unknown as Record<string, unknown>,
        changedByUserId: actorUserId,
        effectiveDate: new Date(),
      }),
    ]);
    cache = null;
    return { ...next, timezone: next.timezone || env.orgTimezone };
  }

  async getWorkingDaysSchedule(): Promise<WorkingDayConfig[]> {
    const doc = await AppSetting.findOne({ key: 'hr_working_days' }).lean();
    const raw = (doc?.value as { days?: WorkingDayConfig[] } | undefined)?.days;
    if (!Array.isArray(raw) || raw.length !== 7) return DEFAULT_WORKING_DAYS_SCHEDULE;
    return raw;
  }

  async updateWorkingDaysSchedule(
    days: WorkingDayConfig[],
    actorUserId: string,
    reason?: string
  ): Promise<WorkingDayConfig[]> {
    const previous = await this.getWorkingDaysSchedule();
    const normalized = WEEKDAY_NAMES.map((label, weekday) => {
      const found = days.find((d) => d.weekday === weekday);
      const status: WeekdayScheduleStatus = found?.status ?? (weekday === 0 ? 'weekly_off' : 'working');
      const workingHours = status === 'weekly_off' ? 0 : Math.max(0, Math.min(24, Number(found?.workingHours ?? 8)));
      return { weekday, label, status, workingHours };
    });

    await AppSetting.findOneAndUpdate(
      { key: 'hr_working_days' },
      { $set: { value: { days: normalized }, updatedByUserId: actorUserId } },
      { upsert: true }
    );
    await ConfigurationAuditLog.create({
      configType: 'working_days',
      action: 'working_days.updated',
      previousValues: { days: previous },
      newValues: { days: normalized },
      changedByUserId: actorUserId,
      effectiveDate: new Date(),
      reason,
    });
    return normalized;
  }

  async getLeaveYearSettings(): Promise<LeaveYearSettings> {
    const doc = await AppSetting.findOne({ key: 'hr_leave_year' }).lean();
    return {
      ...DEFAULT_LEAVE_YEAR_SETTINGS,
      ...((doc?.value ?? {}) as Partial<LeaveYearSettings>),
    };
  }

  async updateLeaveYearSettings(
    patch: Partial<LeaveYearSettings>,
    actorUserId: string,
    reason?: string
  ): Promise<LeaveYearSettings> {
    const previous = await this.getLeaveYearSettings();
    const next: LeaveYearSettings = { ...previous, ...patch };
    await AppSetting.findOneAndUpdate(
      { key: 'hr_leave_year' },
      { $set: { value: next, updatedByUserId: actorUserId } },
      { upsert: true }
    );
    await ConfigurationAuditLog.create({
      configType: 'leave_year',
      action: 'leave_year.updated',
      previousValues: previous as unknown as Record<string, unknown>,
      newValues: next as unknown as Record<string, unknown>,
      changedByUserId: actorUserId,
      effectiveDate: new Date(),
      reason,
    });
    return next;
  }

  clearCache() {
    cache = null;
  }
}

export const settingsService = new SettingsService();
