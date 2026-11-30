import request from 'supertest';
import app from '../app.js';
import { AuditLog, RefreshToken, User } from '../models/index.js';
import { loginAsAdmin, setupTestDb, teardownTestDb } from './helpers/testSetup.js';

describe('Authentication & Authorization Integration Tests', () => {
  const testEmail = `jest.auth.${Date.now()}@worksphere.local`;

  beforeAll(async () => {
    await setupTestDb();
  });

  afterAll(async () => {
    const user = await User.findOneAndDelete({ email: testEmail });
    if (user) {
      await RefreshToken.deleteMany({ userId: user._id });
      await AuditLog.deleteMany({ actorUserId: user._id });
    }
    await teardownTestDb();
  });

  it('registers a new user, validates /auth/me, enforces CSRF on /refresh, and blocks /roles for employee', async () => {
    const agent = request.agent(app);

    const regRes = await agent.post('/api/v1/auth/register').send({
      firstName: 'Jest',
      lastName: 'Auth',
      email: testEmail,
      password: 'Password123',
    });
    expect(regRes.status).toBe(201);
    expect(regRes.body.success).toBe(true);
    expect(regRes.body.data.accessToken).toBeDefined();
    expect(regRes.body.data.user.passwordHash).toBeUndefined();

    const accessToken = regRes.body.data.accessToken as string;

    const meRes = await agent
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.email).toBe(testEmail);
    expect(meRes.body.data.roles).toContain('employee');

    // RBAC check: employee cannot access /roles
    const forbiddenRoles = await agent
      .get('/api/v1/roles')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(forbiddenRoles.status).toBe(403);

    // CSRF check: refresh without X-CSRF-Token must fail with 403
    const csrfFail = await agent.post('/api/v1/auth/refresh');
    expect(csrfFail.status).toBe(403);
  });

  it('rejects invalid credentials with 401 and allows Super Admin to list roles', async () => {
    const badLogin = await request(app).post('/api/v1/auth/login').send({
      email: testEmail,
      password: 'WrongPassword1',
    });
    expect(badLogin.status).toBe(401);

    const adminToken = await loginAsAdmin();
    const rolesRes = await request(app)
      .get('/api/v1/roles')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(rolesRes.status).toBe(200);
    expect(rolesRes.body.data.length).toBeGreaterThanOrEqual(4);
  });
});
