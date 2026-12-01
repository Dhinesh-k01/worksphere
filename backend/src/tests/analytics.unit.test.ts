import request from 'supertest';
import app from '../app.js';
import {
  computeSlaComplianceRate,
  computeUtilizationPct,
} from '../services/report.service.js';
import {
  exportReportQuerySchema,
  reportFilterQuerySchema,
} from '../validators/report.validator.js';

describe('Enterprise Analytics and Reports unit tests', () => {
  it('computes utilization percentage and SLA compliance rate accurately', () => {
    expect(computeUtilizationPct(2400, 40)).toBe(100);
    expect(computeUtilizationPct(1800, 40)).toBe(75);
    expect(computeUtilizationPct(600, 0)).toBe(0);

    expect(computeSlaComplianceRate(0, 0)).toBe(100);
    expect(computeSlaComplianceRate(20, 2)).toBe(90);
    expect(computeSlaComplianceRate(10, 12)).toBe(0);
  });

  it('validates report filter and CSV export schemas', () => {
    const validFilter = reportFilterQuerySchema.safeParse({
      year: '2026',
      month: '12',
    });
    expect(validFilter.success).toBe(true);

    const invalidDateRange = reportFilterQuerySchema.safeParse({
      startDate: '2026-12-10',
      endDate: '2026-12-01',
    });
    expect(invalidDateRange.success).toBe(false);

    for (const exportType of ['time_entries', 'tickets', 'reimbursements', 'employees']) {
      const parsed = exportReportQuerySchema.safeParse({ type: exportType });
      expect(parsed.success).toBe(true);
    }

    const invalidType = exportReportQuerySchema.safeParse({ type: 'unknown' });
    expect(invalidType.success).toBe(false);
  });

  it('requires authentication on analytics and export endpoints', async () => {
    const overviewRes = await request(app).get('/api/v1/reports/overview');
    expect(overviewRes.status).toBe(401);

    const enterpriseRes = await request(app).get('/api/v1/reports/enterprise');
    expect(enterpriseRes.status).toBe(401);

    const exportRes = await request(app).get('/api/v1/reports/export?type=tickets');
    expect(exportRes.status).toBe(401);
  });
});
