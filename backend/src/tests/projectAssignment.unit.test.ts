import request from 'supertest';
import app from '../app.js';
import {
  classifyUtilization,
  computeWeeklyScheduleHours,
} from '../services/projectAssignment.service.js';
import { WorkingDayConfig } from '../services/settings.service.js';
import { createAssignmentSchema } from '../validators/projectAssignment.validator.js';

describe('Project Assignments & Resource Allocation (Unit)', () => {
  it('computes weekly capacity hours from configured working schedule', () => {
    const schedule: WorkingDayConfig[] = [
      { weekday: 0, label: 'Sunday', status: 'weekly_off', workingHours: 0 },
      { weekday: 1, label: 'Monday', status: 'working', workingHours: 8 },
      { weekday: 2, label: 'Tuesday', status: 'working', workingHours: 8 },
      { weekday: 3, label: 'Wednesday', status: 'working', workingHours: 8 },
      { weekday: 4, label: 'Thursday', status: 'working', workingHours: 8 },
      { weekday: 5, label: 'Friday', status: 'working', workingHours: 8 },
      { weekday: 6, label: 'Saturday', status: 'half_day', workingHours: 4 },
    ];
    expect(computeWeeklyScheduleHours(schedule)).toBe(44);
  });

  it('classifies utilization accurately', () => {
    expect(classifyUtilization(0)).toBe('unallocated');
    expect(classifyUtilization(45)).toBe('under_utilized');
    expect(classifyUtilization(80)).toBe('optimal');
    expect(classifyUtilization(120)).toBe('over_allocated');
  });

  it('validates createAssignmentSchema', () => {
    const valid = createAssignmentSchema.safeParse({
      projectId: '507f1f77bcf86cd799439011',
      employeeId: '507f1f77bcf86cd799439012',
      assignedRole: 'Backend Developer',
      startDate: '2026-12-01',
      expectedEndDate: '2026-12-31',
      allocationPercentage: 60,
      estimatedWorkingHours: 120,
    });
    expect(valid.success).toBe(true);

    const badDate = createAssignmentSchema.safeParse({
      projectId: '507f1f77bcf86cd799439011',
      employeeId: '507f1f77bcf86cd799439012',
      assignedRole: 'Backend Developer',
      startDate: '2026-12-31',
      expectedEndDate: '2026-12-01',
      allocationPercentage: 60,
    });
    expect(badDate.success).toBe(false);
  });

  it('blocks unauthenticated access to project assignment endpoints', async () => {
    const [listRes, capRes, createRes] = await Promise.all([
      request(app).get('/api/v1/project-assignments'),
      request(app).get('/api/v1/project-assignments/capacity'),
      request(app).post('/api/v1/project-assignments').send({}),
    ]);
    expect(listRes.status).toBe(401);
    expect(capRes.status).toBe(401);
    expect(createRes.status).toBe(401);
  });
});
