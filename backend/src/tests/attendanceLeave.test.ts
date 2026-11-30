import request from 'supertest';
import app from '../app.js';
import {
  Attendance,
  Department,
  Employee,
  EmployeeLeaveBalance,
  EodReport,
  LeaveBalanceTransaction,
  LeaveRequest,
} from '../models/index.js';
import { flushInProcessJobs } from '../jobs/dispatcher.js';
import { loginAsAdmin, setupTestDb, teardownTestDb } from './helpers/testSetup.js';

describe('Attendance & Leave Workflow Integration Tests', () => {
  let adminToken = '';
  const suffix = Date.now().toString().slice(-5);
  let deptId = '';
  let empId = '';
  let existingAdminEmp = false;

  beforeAll(async () => {
    await setupTestDb();
    adminToken = await loginAsAdmin();

    const adminEmail = process.env.DEV_ADMIN_EMAIL || 'admin.worksphere@gmail.com';
    const existing = await Employee.findOne({ email: adminEmail });
    if (existing) {
      existingAdminEmp = true;
      empId = String(existing._id);
    } else {
      const dept = await Department.create({
        name: `Jest Att Dept ${suffix}`,
        code: `JAD${suffix}`,
      });
      deptId = String(dept._id);

      const emp = await Employee.create({
        employeeCode: `JAE-${suffix}`,
        firstName: 'Admin',
        lastName: 'Emp',
        email: adminEmail,
        phone: '9996665554',
        departmentId: dept._id,
        designation: 'Admin',
        joiningDate: new Date('2026-01-01'),
      });
      empId = String(emp._id);
    }
  });

  afterAll(async () => {
    await flushInProcessJobs();
    if (empId) {
      await LeaveBalanceTransaction.deleteMany({ employeeId: empId });
      await EodReport.deleteMany({ employeeId: empId });
      await Attendance.deleteMany({ employeeId: empId });
      await LeaveRequest.deleteMany({ employeeId: empId });
      await EmployeeLeaveBalance.deleteMany({ employeeId: empId });
      if (!existingAdminEmp) {
        await Employee.deleteOne({ _id: empId });
      }
    }
    if (deptId) await Department.deleteOne({ _id: deptId });
    await teardownTestDb();
  });

  it('prevents duplicate check-in, records check-out, and runs transactional leave workflow', async () => {
    const ci = await request(app)
      .post('/api/v1/attendance/check-in')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({});
    expect(ci.status).toBe(201);

    const dupCi = await request(app)
      .post('/api/v1/attendance/check-in')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({});
    expect(dupCi.status).toBe(409);

    const co = await request(app)
      .post('/api/v1/attendance/check-out')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({});
    expect(co.status).toBe(200);
    expect(co.body.data.checkOutAt).toBeDefined();

    const ltRes = await request(app).get('/api/v1/meta/leave-types');
    const leaveTypeId = ltRes.body.data[0]._id as string;

    const lvRes = await request(app)
      .post('/api/v1/leave/requests')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        leaveTypeId,
        startDate: '2026-12-20',
        endDate: '2026-12-21',
        reason: 'Jest annual leave test',
      });
    expect(lvRes.status).toBe(201);
    const leaveId = lvRes.body.data._id as string;

    // Overlapping leave request rejected with 409
    const overlapRes = await request(app)
      .post('/api/v1/leave/requests')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        leaveTypeId,
        startDate: '2026-12-21',
        endDate: '2026-12-22',
        reason: 'Overlapping',
      });
    expect(overlapRes.status).toBe(409);

    const appRes = await request(app)
      .patch(`/api/v1/leave/requests/${leaveId}/approve`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ comment: 'Approved by Jest' });
    expect(appRes.status).toBe(200);
    expect(appRes.body.data.status).toBe('approved');
  });
});
