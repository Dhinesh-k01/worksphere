import bcrypt from 'bcryptjs';
import { Types } from 'mongoose';
import request from 'supertest';
import app from '../app.js';
import { ADVANCED_ROLE_GRANTS, PERMISSIONS } from '../config/permissions.js';
import {
  Attendance,
  AuditLog,
  ConfigurationAuditLog,
  Department,
  Employee,
  EmployeeLeaveBalance,
  Holiday,
  LeaveBalanceTransaction,
  LeaveType,
  Permission,
  Role,
  User,
} from '../models/index.js';
import { setupTestDb, teardownTestDb } from './helpers/testSetup.js';

describe('HR Configuration, Leave Policy, Holiday Calendar & Attendance Master', () => {
  const suffix = `${Date.now().toString().slice(-6)}${Math.floor(Math.random() * 90 + 10)}`;
  const password = 'Jest@Pass123';
  let deptId = '';
  let createdPolicyId = '';
  let createdHolidayId = '';
  const created = { users: [] as string[], employees: [] as string[] };
  const actors: Record<string, { token: string; userId: string; employeeId: string }> = {};

  const makeActor = async (key: string, roleSlug: string) => {
    const role = await Role.findOne({ slug: roleSlug });
    if (!role) throw new Error(`Role ${roleSlug} missing`);
    const email = `jest.hr.${key}.${suffix}@worksphere.local`;
    const emp = await Employee.create({
      employeeCode: `JHR-${key.toUpperCase()}-${suffix}`,
      firstName: `Hr${key}`,
      lastName: 'Jest',
      email,
      phone: `94${suffix.slice(0, 8).padEnd(8, '0')}`,
      departmentId: deptId,
      designation: 'Engineer',
      joiningDate: new Date('2025-01-01'),
    });
    const user = await User.create({
      email,
      passwordHash: await bcrypt.hash(password, 10),
      firstName: emp.firstName,
      lastName: 'Jest',
      roles: [role._id],
      employeeId: emp._id,
    });
    emp.userId = user._id as Types.ObjectId;
    await emp.save();
    created.users.push(String(user._id));
    created.employees.push(String(emp._id));
    const login = await request(app).post('/api/v1/auth/login').send({ email, password });
    expect(login.status).toBe(200);
    actors[key] = {
      token: login.body.data.accessToken,
      userId: String(user._id),
      employeeId: String(emp._id),
    };
  };

  beforeAll(async () => {
    await setupTestDb();

    // Ensure new HR config permissions are present on super_admin for this test DB
    const hrPermKeys = [
      PERMISSIONS.HR_CONFIG_READ,
      PERMISSIONS.HR_CONFIG_MANAGE,
      PERMISSIONS.LEAVE_POLICY_MANAGE,
      PERMISSIONS.LEAVE_ACCRUAL_MANAGE,
      PERMISSIONS.HOLIDAY_MANAGE,
      PERMISSIONS.ATTENDANCE_POLICY_MANAGE,
      PERMISSIONS.ATTENDANCE_MASTER_READ,
      PERMISSIONS.ATTENDANCE_MASTER_EXPORT,
    ];
    for (const key of hrPermKeys) {
      await Permission.updateOne(
        { key },
        { $setOnInsert: { key, module: 'hr_config', description: key } },
        { upsert: true }
      );
    }
    const permDocs = await Permission.find({ key: { $in: hrPermKeys } }, { _id: 1 }).lean();
    const permIds = permDocs.map((p) => p._id);
    await Role.updateOne(
      { slug: 'super_admin' },
      {
        $addToSet: {
          permissions: { $each: permIds },
          menuKeys: { $each: ADVANCED_ROLE_GRANTS.super_admin.menuKeys },
        },
      }
    );

    const dept = await Department.create({ name: `Jest HR Dept ${suffix}`, code: `JHR${suffix}` });
    deptId = String(dept._id);

    await makeActor('admin', 'super_admin');
    await makeActor('employee', 'employee');
  });

  afterAll(async () => {
    if (createdPolicyId) {
      await LeaveBalanceTransaction.deleteMany({ leaveTypeId: createdPolicyId });
      await EmployeeLeaveBalance.deleteMany({ leaveTypeId: createdPolicyId });
      await LeaveType.deleteOne({ _id: createdPolicyId });
    }
    if (createdHolidayId) {
      await Holiday.deleteOne({ _id: createdHolidayId });
    }
    if (created.employees.length) {
      const eids = created.employees.map((id) => new Types.ObjectId(id));
      await Attendance.deleteMany({ employeeId: { $in: eids } });
      await Employee.deleteMany({ _id: { $in: eids } });
    }
    if (created.users.length) {
      const uids = created.users.map((id) => new Types.ObjectId(id));
      await ConfigurationAuditLog.deleteMany({ changedByUserId: { $in: uids } });
      await AuditLog.deleteMany({ actorUserId: { $in: uids } });
      await User.deleteMany({ _id: { $in: uids } });
    }
    if (deptId) await Department.deleteOne({ _id: deptId });
    await teardownTestDb();
  });

  it('blocks unauthorized employees from HR configuration and Attendance Master', async () => {
    const r1 = await request(app)
      .get('/api/v1/hr-config/overview')
      .set('Authorization', `Bearer ${actors.employee.token}`);
    expect(r1.status).toBe(403);

    const r2 = await request(app)
      .post('/api/v1/hr-config/leave-policies')
      .set('Authorization', `Bearer ${actors.employee.token}`)
      .send({ name: 'Unauthorized Leave', code: 'UL', defaultDaysPerYear: 5 });
    expect(r2.status).toBe(403);

    const r3 = await request(app)
      .get('/api/v1/hr-config/attendance-master?year=2026&month=11')
      .set('Authorization', `Bearer ${actors.employee.token}`);
    expect(r3.status).toBe(403);
  });

  it('creates a leave policy, runs idempotent monthly accrual, and logs configuration history', async () => {
    const createRes = await request(app)
      .post('/api/v1/hr-config/leave-policies')
      .set('Authorization', `Bearer ${actors.admin.token}`)
      .send({
        name: `Jest Wellness Leave ${suffix}`,
        code: `JWL${suffix}`,
        defaultDaysPerYear: 12,
        monthlyAllocation: 1,
        accrualMethod: 'monthly',
        unit: 'days',
        carryForwardEnabled: true,
        carryForwardLimit: 5,
        reason: 'Initial wellness policy setup',
      });
    expect(createRes.status).toBe(201);
    createdPolicyId = createRes.body.data._id;

    // Preview schedule
    const previewRes = await request(app)
      .post('/api/v1/hr-config/leave-policies/preview')
      .set('Authorization', `Bearer ${actors.admin.token}`)
      .send({
        name: 'Jest Wellness Leave',
        defaultDaysPerYear: 12,
        monthlyAllocation: 1,
        accrualMethod: 'monthly',
        unit: 'days',
      });
    expect(previewRes.status).toBe(200);
    expect(previewRes.body.data.schedule).toHaveLength(12);
    expect(previewRes.body.data.schedule[11].cumulativeBalance).toBe(12);

    // Run accrual for 2026-11
    const run1 = await request(app)
      .post('/api/v1/hr-config/accrual/run')
      .set('Authorization', `Bearer ${actors.admin.token}`)
      .send({ year: 2026, month: 11, leaveTypeId: createdPolicyId, dryRun: false });
    expect(run1.status).toBe(200);
    expect(run1.body.data.creditedCount).toBeGreaterThanOrEqual(1);

    // Re-run for same month -> idempotency prevents duplicate credits
    const run2 = await request(app)
      .post('/api/v1/hr-config/accrual/run')
      .set('Authorization', `Bearer ${actors.admin.token}`)
      .send({ year: 2026, month: 11, leaveTypeId: createdPolicyId, dryRun: false });
    expect(run2.status).toBe(200);
    expect(run2.body.data.creditedCount).toBe(0);

    // Configuration history recorded
    const histRes = await request(app)
      .get('/api/v1/hr-config/history?configType=leave_policy')
      .set('Authorization', `Bearer ${actors.admin.token}`);
    expect(histRes.status).toBe(200);
    expect(histRes.body.data.length).toBeGreaterThanOrEqual(1);
  });

  it('manages yearly holidays and computes Attendance Master monthly summary & daily details', async () => {
    const holRes = await request(app)
      .post('/api/v1/hr-config/holidays')
      .set('Authorization', `Bearer ${actors.admin.token}`)
      .send({
        name: `Jest Founder Day ${suffix}`,
        dateKey: '2026-11-10',
        type: 'company',
        isPaid: true,
      });
    expect(holRes.status).toBe(201);
    createdHolidayId = holRes.body.data._id;

    // Seed 2 attendance days for employee: one complete, one missing checkout
    await Attendance.create([
      {
        employeeId: actors.employee.employeeId,
        dateKey: '2026-11-02',
        checkInAt: new Date('2026-11-02T04:00:00.000Z'),
        checkOutAt: new Date('2026-11-02T13:00:00.000Z'),
        workingMinutes: 540,
        status: 'present',
        isLate: false,
        lateMinutes: 0,
      },
      {
        employeeId: actors.employee.employeeId,
        dateKey: '2026-11-03',
        checkInAt: new Date('2026-11-03T04:30:00.000Z'),
        workingMinutes: 0,
        status: 'late',
        isLate: true,
        lateMinutes: 30,
      },
    ]);

    const masterRes = await request(app)
      .get(`/api/v1/hr-config/attendance-master?year=2026&month=11&employeeCode=JHR-EMPLOYEE-${suffix}`)
      .set('Authorization', `Bearer ${actors.admin.token}`);
    expect(masterRes.status).toBe(200);
    expect(masterRes.body.data.items).toHaveLength(1);
    const empRow = masterRes.body.data.items[0];
    expect(empRow.presentDays).toBe(2);
    expect(empRow.completeCheckInOutDays).toBe(1);
    expect(empRow.missingCheckOutDays).toBe(1);
    expect(empRow.lateDays).toBe(1);

    // Daily details
    const dailyRes = await request(app)
      .get(`/api/v1/hr-config/attendance-master/${actors.employee.employeeId}/daily?year=2026&month=11`)
      .set('Authorization', `Bearer ${actors.admin.token}`);
    expect(dailyRes.status).toBe(200);
    const nov2 = dailyRes.body.data.days.find((d: { dateKey: string }) => d.dateKey === '2026-11-02');
    const nov3 = dailyRes.body.data.days.find((d: { dateKey: string }) => d.dateKey === '2026-11-03');
    const nov10 = dailyRes.body.data.days.find((d: { dateKey: string }) => d.dateKey === '2026-11-10');
    expect(nov2.status).toBe('Present');
    expect(nov3.status).toBe('Missing Check-out');
    expect(nov10.status).toBe('Holiday');

    // CSV export
    const csvRes = await request(app)
      .get(`/api/v1/hr-config/attendance-master/export?year=2026&month=11&employeeCode=JHR-EMPLOYEE-${suffix}`)
      .set('Authorization', `Bearer ${actors.admin.token}`);
    expect(csvRes.status).toBe(200);
    expect(csvRes.text).toContain(`JHR-EMPLOYEE-${suffix}`);
  });
});
