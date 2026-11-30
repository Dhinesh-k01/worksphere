import { env } from '../config/env.js';
import { AppSetting, AuditLog } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { parseHHmm } from '../utils/orgTime.js';
import { RequestMeta } from './auth.service.js';

export interface AttendanceSettings {
  /** Send the daily checkout reminder to employees still checked in. */
  checkoutReminderEnabled: boolean;
  /** Org-local HH:mm time of the checkout reminder (default 20:30 IST). */
  checkoutReminderTime: string;
  /** Weekdays (0 = Sunday) on which reminders and EOD automation run. */
  workingDays: number[];
  /** When true, checkout requires the employee's EOD work summary. */
  eodRequiredOnCheckout: boolean;
  /** When true, an EOD report is generated automatically for employees who never check out. */
  eodAutoGenerate: boolean;
  /** Org-local HH:mm time of the automatic EOD generation (must be after the reminder). */
  eodAutoGenerateTime: string;
}

export const DEFAULT_ATTENDANCE_SETTINGS: AttendanceSettings = {
  checkoutReminderEnabled: true,
  checkoutReminderTime: '20:30',
  workingDays: [0, 1, 2, 3, 4, 5, 6],
  eodRequiredOnCheckout: false,
  eodAutoGenerate: true,
  eodAutoGenerateTime: '23:30',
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
    await AuditLog.create({
      actorUserId,
      action: 'settings.attendance_update',
      entityType: 'AppSetting',
      metadata: { before: current, after: next },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });
    cache = null;
    return { ...next, timezone: env.orgTimezone };
  }

  clearCache() {
    cache = null;
  }
}

export const settingsService = new SettingsService();
