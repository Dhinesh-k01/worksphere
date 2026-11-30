import request from 'supertest';
import app from '../app.js';
import { Department, Employee, IdentityRegistry } from '../models/index.js';
import { loginAsAdmin, setupTestDb, teardownTestDb } from './helpers/testSetup.js';

describe('Department & Employee API Integration Tests', () => {
  let adminToken = '';
  const suffix = Date.now().toString().slice(-5);
  const deptCode = `JD${suffix}`;
  const empCode = `JE-${suffix}`;
  const empEmail = `jest.emp.${suffix}@worksphere.local`;
  const empPhone = `99988${suffix}`;
  let deptId = '';
  let empId = '';

  beforeAll(async () => {
    await setupTestDb();
    adminToken = await loginAsAdmin();
  });

  afterAll(async () => {
    await IdentityRegistry.deleteMany({ value: { $in: [empEmail, `+91${empPhone}`] } });
    if (empId) await Employee.deleteOne({ _id: empId });
    if (deptId) await Department.deleteOne({ _id: deptId });
    await teardownTestDb();
  });

  it('creates department and employee, prevents duplicates, and deactivates employee', async () => {
    const deptRes = await request(app)
      .post('/api/v1/departments')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: `Jest Dept ${suffix}`, code: deptCode });
    expect(deptRes.status).toBe(201);
    deptId = deptRes.body.data._id;

    const empRes = await request(app)
      .post('/api/v1/employees')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        employeeCode: empCode,
        firstName: 'Jest',
        lastName: 'Employee',
        email: empEmail,
        phone: empPhone,
        departmentId: deptId,
        designation: 'QA Engineer',
        joiningDate: '2026-01-10',
      });
    expect(empRes.status).toBe(201);
    empId = empRes.body.data._id;

    // Duplicate employeeCode rejected with 409
    const dupRes = await request(app)
      .post('/api/v1/employees')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        employeeCode: empCode,
        firstName: 'Dup',
        lastName: 'User',
        email: `dup.${suffix}@worksphere.local`,
        phone: '9998887775',
        departmentId: deptId,
        designation: 'QA',
        joiningDate: '2026-01-10',
      });
    expect(dupRes.status).toBe(409);

    // Search employee
    const searchRes = await request(app)
      .get(`/api/v1/employees?search=${empCode}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.data.length).toBe(1);

    // Deactivate employee
    const deactRes = await request(app)
      .patch(`/api/v1/employees/${empId}/deactivate`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(deactRes.status).toBe(200);
    expect(deactRes.body.data.employmentStatus).toBe('inactive');
  });

  it('rejects invalid employee payload with 400 validation error', async () => {
    const invalidRes = await request(app)
      .post('/api/v1/employees')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ firstName: 'MissingFields' });
    expect(invalidRes.status).toBe(400);
  });
});
