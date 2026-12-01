import request from 'supertest';
import app from '../app.js';
import {
  resolveDashboardView,
  resolveDateRange,
} from '../services/dashboard.service.js';
import { AuthenticatedUser } from '../types/auth.types.js';
import { dashboardFilterQuerySchema } from '../validators/dashboard.validator.js';

const makeUser = (overrides: Partial<AuthenticatedUser>): AuthenticatedUser => ({
  userId: '507f1f77bcf86cd799439011',
  email: 'user@worksphere.local',
  firstName: 'Test',
  lastName: 'User',
  roles: ['employee'],
  permissions: ['employee.read'],
  menuKeys: ['dashboard'],
  ...overrides,
});

describe('Enterprise Intelligence Dashboard unit tests', () => {
  it('resolves role views according to centralized dashboard permissions and blocks unauthorized/client users', () => {
    const director = makeUser({
      roles: ['director'],
      permissions: ['dashboard.management.view', 'dashboard.hr.view'],
    });
    expect(resolveDashboardView(director)).toBe('director');
    expect(resolveDashboardView(director, 'hr')).toBe('hr');
    expect(() => resolveDashboardView(director, 'project_manager')).toThrow();

    const hr = makeUser({
      roles: ['hr_manager'],
      permissions: ['dashboard.hr.view', 'employee.create', 'attendance.manage'],
    });
    expect(resolveDashboardView(hr)).toBe('hr');
    expect(() => resolveDashboardView(hr, 'director')).toThrow();

    const employee = makeUser({
      roles: ['employee'],
      permissions: ['dashboard.employee.view', 'task.read'],
    });
    expect(resolveDashboardView(employee)).toBe('employee');
    expect(() => resolveDashboardView(employee, 'director')).toThrow();
    expect(() => resolveDashboardView(employee, 'hr')).toThrow();

    const defaultDenied = makeUser({
      roles: ['employee'],
      permissions: ['task.read'],
    });
    expect(() => resolveDashboardView(defaultDenied)).toThrow(
      'You do not have permission to access any dashboard'
    );

    const client = makeUser({ roles: ['client'], permissions: ['client_portal.view'] });
    expect(() => resolveDashboardView(client)).toThrow(
      'You do not have permission to access any dashboard'
    );
  });

  it('resolves reporting date ranges and previous comparison periods accurately', () => {
    const custom = resolveDateRange({
      dateRange: 'custom',
      startDate: '2026-11-01',
      endDate: '2026-11-10',
    });
    expect(custom.startKey).toBe('2026-11-01');
    expect(custom.endKey).toBe('2026-11-10');
    expect(custom.prevStartKey).toBe('2026-10-22');
    expect(custom.prevEndKey).toBe('2026-10-31');

    const holidays = new Set(['2026-11-04']);
    const withHoliday = resolveDateRange(
      { dateRange: 'custom', startDate: '2026-11-02', endDate: '2026-11-06' },
      holidays
    );
    expect(withHoliday.workingDays).toBe(4);
  });

  it('validates dashboard filter query schemas', () => {
    const ok = dashboardFilterQuerySchema.safeParse({
      dateRange: 'this_quarter',
      departmentId: '507f1f77bcf86cd799439011',
    });
    expect(ok.success).toBe(true);

    const bad = dashboardFilterQuerySchema.safeParse({
      dateRange: 'custom',
      startDate: 'invalid-date',
    });
    expect(bad.success).toBe(false);
  });

  it('requires authentication on all dashboard endpoints', async () => {
    const res1 = await request(app).get('/api/v1/dashboard');
    expect(res1.status).toBe(401);
    const res2 = await request(app).get('/api/v1/dashboard/management');
    expect(res2.status).toBe(401);
    const res3 = await request(app).get('/api/v1/dashboard/hr');
    expect(res3.status).toBe(401);
    const res4 = await request(app).get('/api/v1/dashboard/project-manager');
    expect(res4.status).toBe(401);
    const res5 = await request(app).get('/api/v1/dashboard/team-leader');
    expect(res5.status).toBe(401);
    const res6 = await request(app).get('/api/v1/dashboard/employee');
    expect(res6.status).toBe(401);
  });
});
