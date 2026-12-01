import request from 'supertest';
import app from '../app.js';
import { computeProjectProgress } from '../services/projectProgress.service.js';
import { createMilestoneSchema, createProjectSchema } from '../validators/project.validator.js';

describe('Project Master Enhancement (Unit)', () => {
  it('computes progress excluding cancelled by default and never counting in_review as completed', () => {
    const counts = [
      { _id: 'completed', count: 2 },
      { _id: 'in_review', count: 1 },
      { _id: 'in_progress', count: 1 },
      { _id: 'cancelled', count: 2 },
    ];

    const resExcluded = computeProjectProgress(counts, true);
    expect(resExcluded).toEqual({
      progress: 50,
      completedTaskCount: 2,
      totalTaskCount: 4,
      remainingTaskCount: 2,
    });

    const resIncluded = computeProjectProgress(counts, false);
    expect(resIncluded).toEqual({
      progress: 33,
      completedTaskCount: 2,
      totalTaskCount: 6,
      remainingTaskCount: 4,
    });

    expect(computeProjectProgress([], true).progress).toBe(0);
  });

  it('validates extended project and milestone schemas', () => {
    const validProj = createProjectSchema.safeParse({
      name: 'Enterprise ERP',
      code: 'ERP-01',
      clientId: '507f1f77bcf86cd799439011',
      managerId: '507f1f77bcf86cd799439012',
      startDate: '2026-12-01',
      status: 'not_started',
      estimatedHours: 240,
      technologyCategory: 'Web Platform',
      repositoryUrl: 'https://github.com/org/erp',
      excludeCancelledInProgress: true,
      autoCompleteOn100: false,
    });
    expect(validProj.success).toBe(true);

    const validMilestone = createMilestoneSchema.safeParse({
      title: 'Beta Release',
      dueDate: '2026-12-15',
      clientVisible: true,
    });
    expect(validMilestone.success).toBe(true);
  });

  it('blocks unauthenticated access to milestone and analytics endpoints', async () => {
    const id = '507f1f77bcf86cd799439011';
    const [mRes, aRes] = await Promise.all([
      request(app).get(`/api/v1/projects/${id}/milestones`),
      request(app).get(`/api/v1/projects/${id}/analytics`),
    ]);
    expect(mRes.status).toBe(401);
    expect(aRes.status).toBe(401);
  });
});
