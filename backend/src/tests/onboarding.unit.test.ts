import request from 'supertest';
import app from '../app.js';
import { resolveOnboardingJourney } from '../services/onboarding.service.js';
import { AuthenticatedUser } from '../types/auth.types.js';
import { updateOnboardingSchema } from '../validators/onboarding.validator.js';

const makeUser = (overrides: Partial<AuthenticatedUser>): AuthenticatedUser => ({
  userId: '507f1f77bcf86cd799439011',
  email: 'user@worksphere.local',
  firstName: 'Test',
  lastName: 'User',
  roles: [],
  permissions: [],
  menuKeys: [],
  ...overrides,
});

describe('WorkSphere Onboarding & Guided Tour (Unit)', () => {
  it('resolves role-based onboarding journeys accurately and isolates clients', () => {
    expect(
      resolveOnboardingJourney(
        makeUser({
          roles: ['client'],
          clientId: '507f1f77bcf86cd799439099',
          permissions: ['client_portal.view', 'ticket.read'],
        })
      )
    ).toBe('client');

    expect(
      resolveOnboardingJourney(
        makeUser({
          roles: ['super_admin'],
          permissions: ['roles.manage', 'dashboard.management.view'],
        })
      )
    ).toBe('super_admin_director');

    expect(
      resolveOnboardingJourney(
        makeUser({
          roles: ['managing_director'],
          permissions: ['dashboard.management.view'],
        })
      )
    ).toBe('super_admin_director');

    expect(
      resolveOnboardingJourney(
        makeUser({
          roles: ['hr_manager'],
          permissions: ['dashboard.hr.view', 'hr.config.manage'],
        })
      )
    ).toBe('hr');

    expect(
      resolveOnboardingJourney(
        makeUser({
          roles: ['project_manager'],
          permissions: ['dashboard.project_manager.view', 'project.create'],
        })
      )
    ).toBe('project_manager');

    expect(
      resolveOnboardingJourney(
        makeUser({
          roles: ['team_leader'],
          permissions: ['dashboard.team_leader.view'],
        })
      )
    ).toBe('team_leader');

    expect(
      resolveOnboardingJourney(
        makeUser({
          roles: ['employee'],
          permissions: ['dashboard.employee.view', 'attendance.read'],
        })
      )
    ).toBe('employee');
  });

  it('validates onboarding update payloads via Zod schema', () => {
    const valid = updateOnboardingSchema.safeParse({
      welcomeScreenCompleted: true,
      tourStarted: true,
      currentStep: 2,
      completeStepId: 'sa_departments',
    });
    expect(valid.success).toBe(true);

    const invalidStep = updateOnboardingSchema.safeParse({
      currentStep: -1,
    });
    expect(invalidStep.success).toBe(false);
  });

  it('requires authentication on GET, PATCH, and POST /api/v1/onboarding endpoints', async () => {
    const getRes = await request(app).get('/api/v1/onboarding');
    expect(getRes.status).toBe(401);

    const patchRes = await request(app)
      .patch('/api/v1/onboarding')
      .send({ welcomeScreenCompleted: true });
    expect(patchRes.status).toBe(401);

    const replayRes = await request(app).post('/api/v1/onboarding/replay');
    expect(replayRes.status).toBe(401);
  });
});
