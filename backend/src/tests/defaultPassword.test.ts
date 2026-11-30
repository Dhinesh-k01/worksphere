import request from 'supertest';
import app from '../app.js';
import { Department, Employee, IdentityRegistry, RefreshToken, User } from '../models/index.js';
import { loginAsAdmin, setupTestDb, teardownTestDb } from './helpers/testSetup.js';

/** Admin-created employees get a login with the default password and must change it. */
describe('Default password for admin-created accounts', () => {
  const suffix = `${Date.now().toString().slice(-6)}${Math.floor(Math.random() * 90 + 10)}`;
  const email = `jest.default.${suffix}@worksphere.local`;
  let adminToken = '';
  let deptId = '';
  let employeeId = '';

  beforeAll(async () => {
    await setupTestDb();
    adminToken = await loginAsAdmin();
    const dept = await Department.create({ name: `Jest Pwd Dept ${suffix}`, code: `JPWD${suffix}` });
    deptId = String(dept._id);
  });

  afterAll(async () => {
    const user = await User.findOne({ email }).lean();
    if (user) await RefreshToken.deleteMany({ userId: user._id });
    await User.deleteMany({ email });
    await IdentityRegistry.deleteMany({ value: email });
    if (employeeId) {
      await IdentityRegistry.deleteMany({ employeeId });
      await Employee.deleteOne({ _id: employeeId });
    }
    await Department.deleteOne({ _id: deptId });
    await teardownTestDb();
  });

  it('creates a login with Test@123, flags it, and requires a different new password', async () => {
    const created = await request(app)
      .post('/api/v1/employees')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        employeeCode: `JPWD-${suffix}`,
        firstName: 'Default',
        lastName: 'Password',
        email,
        countryCode: '+91',
        mobileNumber: `9${suffix.padEnd(9, '1').slice(0, 9)}`,
        departmentId: deptId,
        designation: 'Engineer',
        joiningDate: '2025-01-01',
      });
    expect(created.status).toBe(201);
    employeeId = created.body.data._id;
    expect(created.body.data.loginAccount).toMatchObject({ created: true, mustChangePassword: true });
    expect(JSON.stringify(created.body)).not.toContain('Test@123');

    const login = await request(app).post('/api/v1/auth/login').send({ email, password: 'Test@123' });
    expect(login.status).toBe(200);
    expect(login.body.data.user.mustChangePassword).toBe(true);
    expect(login.body.data.user.employeeId).toBe(employeeId);
    const token = login.body.data.accessToken;

    const sameAsDefault = await request(app)
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: 'Test@123', newPassword: 'Test@123' });
    expect(sameAsDefault.status).toBe(400);

    const changed = await request(app)
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: 'Test@123', newPassword: 'MyOwnPass@456' });
    expect(changed.status).toBe(200);

    expect((await request(app).post('/api/v1/auth/login').send({ email, password: 'Test@123' })).status).toBe(401);
    const relogin = await request(app).post('/api/v1/auth/login').send({ email, password: 'MyOwnPass@456' });
    expect(relogin.status).toBe(200);
    expect(relogin.body.data.user.mustChangePassword).toBe(false);
  });
});
