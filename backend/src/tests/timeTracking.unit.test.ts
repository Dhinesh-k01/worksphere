import request from 'supertest';
import app from '../app.js';
import {
  calculateTimerDurations,
  computeEntryDurationMinutes,
} from '../services/timeTracking.service.js';
import {
  createManualTimeEntrySchema,
  reviewTimeEntrySchema,
} from '../validators/timeTracking.validator.js';

describe('Time Tracking (Unit)', () => {
  it('calculates timer duration excluding accumulated and active pause breaks', () => {
    const startedAt = new Date('2026-12-01T04:00:00.000Z');
    const pausedAt = new Date('2026-12-01T05:00:00.000Z');
    const now = new Date('2026-12-01T05:30:00.000Z');

    // 90 mins elapsed, 10 mins prior break + 30 mins current pause = 40 mins break -> 50 mins worked
    const res = calculateTimerDurations({
      startedAt,
      now,
      status: 'paused',
      pausedAt,
      accumulatedBreakSeconds: 600,
    });
    expect(res.durationMinutes).toBe(50);
    expect(res.breakMinutes).toBe(40);
  });

  it('computes net manual entry duration and rejects non-positive net duration', () => {
    const start = new Date('2026-12-01T04:00:00.000Z');
    const end = new Date('2026-12-01T06:00:00.000Z');
    expect(computeEntryDurationMinutes(start, end, 30)).toBe(90);
    expect(() => computeEntryDurationMinutes(start, end, 120)).toThrow();
  });

  it('validates manual time entry and review schemas', () => {
    const validManual = createManualTimeEntrySchema.safeParse({
      projectId: '507f1f77bcf86cd799439011',
      startTime: '2026-12-01T09:30:00.000Z',
      endTime: '2026-12-01T11:30:00.000Z',
      breakMinutes: 15,
      description: 'Implemented API endpoints',
      billable: true,
    });
    expect(validManual.success).toBe(true);

    expect(reviewTimeEntrySchema.safeParse({ status: 'rejected' }).success).toBe(false);
    expect(
      reviewTimeEntrySchema.safeParse({ status: 'rejected', reason: 'Wrong project selected' })
        .success
    ).toBe(true);
  });

  it('blocks unauthenticated access to time tracking endpoints', async () => {
    const [timerRes, entriesRes, sumRes] = await Promise.all([
      request(app).get('/api/v1/time-tracking/timer'),
      request(app).get('/api/v1/time-tracking/entries'),
      request(app).get('/api/v1/time-tracking/summary'),
    ]);
    expect(timerRes.status).toBe(401);
    expect(entriesRes.status).toBe(401);
    expect(sumRes.status).toBe(401);
  });
});
