import request from 'supertest';
import app from '../app.js';
import {
  computeYearsOfService,
  isMilestoneAnniversary,
} from '../services/celebrations.service.js';
import { createEmployeeSchema } from '../validators/employee.validator.js';

describe('HR Enhancements (Unit)', () => {
  it('computes years of service accurately relative to joining date', () => {
    const join = new Date('2021-12-01T00:00:00.000Z');
    expect(computeYearsOfService(join, new Date('2026-11-30T00:00:00.000Z'))).toBe(4);
    expect(computeYearsOfService(join, new Date('2026-12-01T00:00:00.000Z'))).toBe(5);
  });

  it('identifies milestone work anniversaries', () => {
    expect(isMilestoneAnniversary(1)).toBe(true);
    expect(isMilestoneAnniversary(2)).toBe(false);
    expect(isMilestoneAnniversary(3)).toBe(true);
    expect(isMilestoneAnniversary(5)).toBe(true);
    expect(isMilestoneAnniversary(10)).toBe(true);
  });

  it('validates extended employee profile fields', () => {
    const valid = createEmployeeSchema.safeParse({
      employeeCode: 'EMP-101',
      firstName: 'Ananya',
      email: 'ananya@worksphere.in',
      mobileNumber: '9876543210',
      departmentId: '507f1f77bcf86cd799439011',
      designation: 'HR Specialist',
      joiningDate: '2024-01-15',
      dateOfBirth: '1996-05-20',
      hideBirthday: false,
      workLocation: 'Bengaluru',
      employeeType: 'full_time',
      skills: ['HRIS', 'Recruitment'],
    });
    expect(valid.success).toBe(true);
  });

  it('blocks unauthenticated access to holiday calendar and celebrations endpoints', async () => {
    const [hRes, cRes] = await Promise.all([
      request(app).get('/api/v1/hr-config/holidays/calendar'),
      request(app).get('/api/v1/hr-config/celebrations'),
    ]);
    expect(hRes.status).toBe(401);
    expect(cRes.status).toBe(401);
  });
});
