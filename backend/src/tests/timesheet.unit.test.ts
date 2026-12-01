import request from 'supertest';
import app from '../app.js';
import {
  computeTimesheetPeriodBounds,
  summarizeTimesheetEntries,
} from '../services/timesheet.service.js';
import {
  reopenTimesheetSchema,
  reviewTimesheetSchema,
} from '../validators/timesheet.validator.js';

describe('Timesheet Management (Unit)', () => {
  it('computes daily, weekly (Mon-Sun), and monthly period bounds', () => {
    expect(computeTimesheetPeriodBounds('daily', '2026-12-02')).toEqual({
      periodStart: '2026-12-02',
      periodEnd: '2026-12-02',
    });
    // 2026-12-02 is Wednesday -> week is Mon 2026-11-30 to Sun 2026-12-06
    expect(computeTimesheetPeriodBounds('weekly', '2026-12-02')).toEqual({
      periodStart: '2026-11-30',
      periodEnd: '2026-12-06',
    });
    expect(computeTimesheetPeriodBounds('monthly', '2026-12-15')).toEqual({
      periodStart: '2026-12-01',
      periodEnd: '2026-12-31',
    });
  });

  it('summarizes time entries into totals and project breakdown', () => {
    const p1 = '507f1f77bcf86cd799439011';
    const p2 = '507f1f77bcf86cd799439012';
    const summary = summarizeTimesheetEntries([
      {
        _id: '507f1f77bcf86cd799439021',
        durationMinutes: 120,
        billable: true,
        projectId: { _id: p1, name: 'Alpha', code: 'ALP' },
      },
      {
        _id: '507f1f77bcf86cd799439022',
        durationMinutes: 60,
        billable: false,
        projectId: { _id: p1, name: 'Alpha', code: 'ALP' },
      },
      {
        _id: '507f1f77bcf86cd799439023',
        durationMinutes: 90,
        billable: true,
        projectId: { _id: p2, name: 'Beta', code: 'BET' },
      },
    ]);

    expect(summary.totalMinutes).toBe(270);
    expect(summary.billableMinutes).toBe(210);
    expect(summary.nonBillableMinutes).toBe(60);
    expect(summary.projectBreakdown).toHaveLength(2);
    expect(summary.projectBreakdown[0].projectCode).toBe('ALP');
    expect(summary.projectBreakdown[0].minutes).toBe(180);
  });

  it('validates review and reopen schemas', () => {
    expect(reviewTimesheetSchema.safeParse({ status: 'rejected' }).success).toBe(false);
    expect(
      reviewTimesheetSchema.safeParse({ status: 'rejected', comment: 'Missing task ref' }).success
    ).toBe(true);
    expect(reopenTimesheetSchema.safeParse({ reason: 'Adjustment needed' }).success).toBe(true);
  });

  it('blocks unauthenticated access to timesheet endpoints', async () => {
    const [listRes, genRes] = await Promise.all([
      request(app).get('/api/v1/timesheets'),
      request(app).post('/api/v1/timesheets/generate').send({ periodType: 'weekly' }),
    ]);
    expect(listRes.status).toBe(401);
    expect(genRes.status).toBe(401);
  });
});
