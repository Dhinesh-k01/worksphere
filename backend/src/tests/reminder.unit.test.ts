import request from 'supertest';
import app from '../app.js';
import {
  computeNextRecurrenceDate,
  isInQuietHours,
} from '../services/reminder.service.js';
import {
  createReminderSchema,
  snoozeReminderSchema,
  updatePreferencesSchema,
} from '../validators/reminder.validator.js';

describe('Reminders and Notification Preferences unit tests', () => {
  it('computes next recurrence dates accurately', () => {
    const base = new Date('2026-12-01T09:00:00.000Z');
    expect(computeNextRecurrenceDate(base, 'none')).toBeNull();
    expect(computeNextRecurrenceDate(base, 'daily')?.toISOString()).toBe(
      '2026-12-02T09:00:00.000Z'
    );
    expect(computeNextRecurrenceDate(base, 'weekly')?.toISOString()).toBe(
      '2026-12-08T09:00:00.000Z'
    );
    expect(computeNextRecurrenceDate(base, 'monthly')?.toISOString()).toBe(
      '2027-01-01T09:00:00.000Z'
    );
  });

  it('evaluates same-day and overnight quiet hours in org timezone', () => {
    // 2026-12-01T17:30:00Z === 23:00 Asia/Kolkata
    const lateNightIst = new Date('2026-12-01T17:30:00.000Z');
    // 2026-12-01T06:30:00Z === 12:00 Asia/Kolkata
    const noonIst = new Date('2026-12-01T06:30:00.000Z');

    expect(isInQuietHours(lateNightIst, '22:00', '07:00')).toBe(true);
    expect(isInQuietHours(noonIst, '22:00', '07:00')).toBe(false);
    expect(isInQuietHours(noonIst, '11:00', '13:00')).toBe(true);
    expect(isInQuietHours(lateNightIst, '', '')).toBe(false);
  });

  it('validates reminder and preference Zod schemas', () => {
    const validRem = createReminderSchema.safeParse({
      title: 'Submit weekly timesheet',
      remindAt: '2026-12-05T10:00:00.000Z',
      recurrence: 'weekly',
      entityType: 'timesheet',
    });
    expect(validRem.success).toBe(true);

    const invalidSnooze = snoozeReminderSchema.safeParse({ minutes: 1 });
    expect(invalidSnooze.success).toBe(false);

    const validSnooze = snoozeReminderSchema.safeParse({ minutes: 30 });
    expect(validSnooze.success).toBe(true);

    const invalidQuietHours = updatePreferencesSchema.safeParse({
      quietHoursStart: '25:99',
    });
    expect(invalidQuietHours.success).toBe(false);

    const validPrefs = updatePreferencesSchema.safeParse({
      inAppEnabled: true,
      soundEnabled: false,
      quietHoursStart: '22:00',
      quietHoursEnd: '08:00',
      meetingReminderMinutes: 15,
      mutedTypes: ['chat_message'],
    });
    expect(validPrefs.success).toBe(true);
  });

  it('requires authentication on reminder and preference endpoints', async () => {
    const listRes = await request(app).get('/api/v1/reminders');
    expect(listRes.status).toBe(401);

    const prefsRes = await request(app).get('/api/v1/reminders/preferences');
    expect(prefsRes.status).toBe(401);

    const createRes = await request(app).post('/api/v1/reminders').send({
      title: 'Test',
      remindAt: '2026-12-05T10:00:00.000Z',
    });
    expect(createRes.status).toBe(401);
  });
});
