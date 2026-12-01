import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { env } from '../config/env.js';
import {
  ActiveTimer,
  Attendance,
  AuditLog,
  Client,
  Conversation,
  ConversationMember,
  Department,
  Employee,
  EmployeeLeaveBalance,
  EodReport,
  Holiday,
  LeaveBalanceTransaction,
  LeaveRequest,
  LeaveType,
  Meeting,
  Message,
  MessageReaction,
  Notification,
  OrganizationalEvent,
  Project,
  ProjectAssignment,
  ProjectDocument,
  ProjectFolder,
  ProjectMilestone,
  Reimbursement,
  Reminder,
  Role,
  Task,
  TaskStatusHistory,
  Ticket,
  TimeEntry,
  Timesheet,
  User,
} from '../models/index.js';
import { projectProgressService } from '../services/projectProgress.service.js';
import { syncPermissionsAndSuperAdmin } from '../services/rbacSync.service.js';
import { getOrgDateKey } from '../utils/orgTime.js';

export const TEST_SEED_TAG = 'ws-enterprise-test-seed-v1';

const BCRYPT_ROUNDS = 12;

export interface SeedStats {
  inserted: number;
  updated: number;
  skipped: number;
  failed: number;
}

const bump = (stats: SeedStats, key: keyof SeedStats) => {
  stats[key] += 1;
};

const addDays = (base: Date, days: number): Date => {
  const d = new Date(base);
  d.setUTCDate(d.getUTCDate() + days);
  return d;
};

const toDateKey = (d: Date): string => d.toISOString().slice(0, 10);

const isWeekend = (d: Date): boolean => {
  const day = d.getUTCDay();
  return day === 0 || day === 6;
};

export const assertNonProductionEnvironment = (nodeEnv: string = env.nodeEnv) => {
  if (nodeEnv === 'production') {
    throw new Error(
      'Refusing to run test-data seed in production (NODE_ENV=production).'
    );
  }
};

export async function runTestDataSeed(): Promise<SeedStats> {
  assertNonProductionEnvironment(env.nodeEnv);

  const stats: SeedStats = { inserted: 0, updated: 0, skipped: 0, failed: 0 };
  const now = new Date();
  const todayKey = getOrgDateKey(now);
  const currentYear = now.getUTCFullYear();

  // Ensure RBAC permissions & system roles exist without altering existing role assignments
  await syncPermissionsAndSuperAdmin();

  const roles = await Role.find({ isActive: true }).select('_id slug name').lean();
  const roleBySlug = new Map(roles.map((r) => [r.slug, r._id]));

  const mdRoleId = roleBySlug.get('managing_director') ?? roleBySlug.get('director');
  const pmRoleId = roleBySlug.get('project_manager');
  const tlRoleId = roleBySlug.get('team_leader');
  const empRoleId = roleBySlug.get('employee');
  const clientRoleId = roleBySlug.get('client');

  if (!mdRoleId || !pmRoleId || !tlRoleId || !empRoleId || !clientRoleId) {
    throw new Error(
      'Required system roles (managing_director, project_manager, team_leader, employee, client) were not found. Run npm run db:seed first.'
    );
  }

  // 1. Departments
  const deptSpecs = [
    {
      name: 'Executive / Management',
      code: 'EXEC',
      description: 'Executive leadership, strategy, and company governance',
    },
    {
      name: 'Engineering',
      code: 'ENG',
      description: 'Software architecture, full-stack development, and platform engineering',
    },
    {
      name: 'Quality Assurance',
      code: 'QA',
      description: 'Manual, automation, and release quality engineering',
    },
    {
      name: 'Product Management',
      code: 'PM',
      description: 'Product roadmap, client delivery, and program coordination',
    },
    {
      name: 'Human Resources',
      code: 'HR',
      description: 'People operations, attendance, leave policy, and employee engagement',
    },
  ];

  const deptByName = new Map<string, typeof Department.prototype>();
  for (const spec of deptSpecs) {
    let dept = await Department.findOne({ $or: [{ code: spec.code }, { name: spec.name }] });
    if (!dept) {
      dept = await Department.create({ ...spec, isActive: true });
      bump(stats, 'inserted');
    } else {
      bump(stats, 'skipped');
    }
    deptByName.set(spec.name, dept);
  }

  // 2. Five Primary Internal Employees & Linked Users (never overwrite existing passwords)
  const devFallbackPassword = process.env.TEST_USER_PASSWORD || 'WorkSphere@Dev2026!';
  const hashedDevPassword = await bcrypt.hash(devFallbackPassword, BCRYPT_ROUNDS);

  const dobSoon1 = new Date(Date.UTC(1995, now.getUTCMonth(), Math.min(28, now.getUTCDate() + 3)));
  const dobSoon2 = new Date(Date.UTC(1994, now.getUTCMonth(), Math.min(28, now.getUTCDate() + 8)));
  const annivSoonDate = new Date(Date.UTC(currentYear - 2, now.getUTCMonth(), Math.min(28, now.getUTCDate() + 4)));

  const employeeSpecs = [
    {
      employeeCode: 'IV-1200',
      firstName: 'Vignesh',
      lastName: '',
      email: 'vignesh@imaginetventures.com',
      departmentName: 'Executive / Management',
      designation: 'Managing Director',
      roleId: mdRoleId,
      joiningDate: new Date('2021-01-15T00:00:00.000Z'),
      dateOfBirth: new Date('1986-05-18T00:00:00.000Z'),
      mobileNumber: '9840012000',
      reportsToCode: null as string | null,
    },
    {
      employeeCode: 'IV-1202',
      firstName: 'Sathish',
      lastName: 'Kumar',
      email: 'sathish@imaginetventures.com',
      departmentName: 'Product Management',
      designation: 'Manager',
      roleId: pmRoleId,
      joiningDate: new Date('2022-03-10T00:00:00.000Z'),
      dateOfBirth: new Date('1990-08-22T00:00:00.000Z'),
      mobileNumber: '9840012002',
      reportsToCode: 'IV-1200',
    },
    {
      employeeCode: 'IV-1204',
      firstName: 'Velmurugan',
      lastName: 'S',
      email: 'velmurugan@imaginetventures.com',
      departmentName: 'Engineering',
      designation: 'Team Leader',
      roleId: tlRoleId,
      joiningDate: new Date('2022-07-04T00:00:00.000Z'),
      dateOfBirth: new Date('1992-11-09T00:00:00.000Z'),
      mobileNumber: '9840012004',
      reportsToCode: 'IV-1202',
    },
    {
      employeeCode: 'IV-1201',
      firstName: 'Dhinesh',
      lastName: 'Kumar',
      email: 'dhinesh@imaginetventures.com',
      departmentName: 'Engineering',
      designation: 'Full-Stack Developer',
      roleId: empRoleId,
      joiningDate: annivSoonDate,
      dateOfBirth: dobSoon1,
      mobileNumber: '9840012001',
      reportsToCode: 'IV-1204',
    },
    {
      employeeCode: 'IV-1203',
      firstName: 'Daniel',
      lastName: 'Thomas',
      email: 'daniel@imaginetventures.com',
      departmentName: 'Quality Assurance',
      designation: 'Senior Tester',
      roleId: empRoleId,
      joiningDate: new Date('2024-02-12T00:00:00.000Z'),
      dateOfBirth: dobSoon2,
      mobileNumber: '9840012003',
      reportsToCode: 'IV-1204',
    },
  ];

  const empByCode = new Map<string, typeof Employee.prototype>();
  const userByCode = new Map<string, typeof User.prototype>();

  for (const spec of employeeSpecs) {
    const dept = deptByName.get(spec.departmentName)!;
    let emp = await Employee.findOne({
      $or: [{ employeeCode: spec.employeeCode }, { email: spec.email }],
    });
    if (!emp) {
      emp = await Employee.create({
        employeeCode: spec.employeeCode,
        firstName: spec.firstName,
        lastName: spec.lastName,
        email: spec.email,
        phone: `+91${spec.mobileNumber}`,
        countryCode: '+91',
        mobileNumber: spec.mobileNumber,
        phoneE164: `+91${spec.mobileNumber}`,
        departmentId: dept._id,
        designation: spec.designation,
        joiningDate: spec.joiningDate,
        dateOfBirth: spec.dateOfBirth,
        employeeType: 'full_time',
        workLocation: 'Chennai HQ',
        employmentStatus: 'active',
      });
      bump(stats, 'inserted');
    } else {
      emp.departmentId = dept._id;
      emp.designation = spec.designation;
      emp.employmentStatus = 'active';
      if (!emp.dateOfBirth) emp.dateOfBirth = spec.dateOfBirth;
      await emp.save();
      bump(stats, 'updated');
    }

    let usr = await User.findOne({ email: spec.email });
    if (!usr) {
      usr = await User.create({
        email: spec.email,
        passwordHash: hashedDevPassword,
        firstName: spec.firstName,
        lastName: spec.lastName,
        countryCode: '+91',
        mobileNumber: spec.mobileNumber,
        phoneE164: `+91${spec.mobileNumber}`,
        roles: [spec.roleId],
        employeeId: emp._id,
        status: 'active',
        isActive: true,
        mustChangePassword: false,
      });
      bump(stats, 'inserted');
    } else {
      let changed = false;
      if (!usr.employeeId) {
        usr.employeeId = emp._id;
        changed = true;
      }
      if (usr.status !== 'active') {
        usr.status = 'active';
        usr.isActive = true;
        changed = true;
      }
      if (changed) {
        await usr.save();
        bump(stats, 'updated');
      } else {
        bump(stats, 'skipped');
      }
    }

    if (!emp.userId || String(emp.userId) !== String(usr._id)) {
      emp.userId = usr._id;
      await emp.save();
    }

    empByCode.set(spec.employeeCode, emp);
    userByCode.set(spec.employeeCode, usr);
  }

  // Link reporting managers & department heads
  for (const spec of employeeSpecs) {
    if (!spec.reportsToCode) continue;
    const emp = empByCode.get(spec.employeeCode)!;
    const mgr = empByCode.get(spec.reportsToCode)!;
    if (!emp.reportingManagerId || String(emp.reportingManagerId) !== String(mgr._id)) {
      emp.reportingManagerId = mgr._id;
      await emp.save();
    }
  }

  const vigneshEmp = empByCode.get('IV-1200')!;
  const dhineshEmp = empByCode.get('IV-1201')!;
  const sathishEmp = empByCode.get('IV-1202')!;
  const danielEmp = empByCode.get('IV-1203')!;
  const velEmp = empByCode.get('IV-1204')!;

  const vigneshUser = userByCode.get('IV-1200')!;
  const dhineshUser = userByCode.get('IV-1201')!;
  const sathishUser = userByCode.get('IV-1202')!;
  const danielUser = userByCode.get('IV-1203')!;
  const velUser = userByCode.get('IV-1204')!;

  await Department.updateOne({ code: 'EXEC' }, { $set: { managerId: vigneshEmp._id } });
  await Department.updateOne({ code: 'PM' }, { $set: { managerId: sathishEmp._id } });
  await Department.updateOne({ code: 'ENG' }, { $set: { managerId: velEmp._id } });
  await Department.updateOne({ code: 'QA' }, { $set: { managerId: danielEmp._id } });

  // 3. Clients & Client Portal Contacts (active, invited, disabled)
  const clientSpecs = [
    {
      clientId: 'CL-TEST-001',
      companyName: 'Acme Manufacturing Ltd',
      clientType: 'enterprise' as const,
      primaryContactPerson: 'Anita Sharma',
      contactEmail: 'anita.sharma@acme-test.example',
      phoneNumber: '9840100001',
      industry: 'Manufacturing',
      accountManagerId: sathishEmp._id,
      status: 'active' as const,
      isActive: true,
      portalStatus: 'active' as const,
    },
    {
      clientId: 'CL-TEST-002',
      companyName: 'NovaTech FinServe Pvt Ltd',
      clientType: 'mid_market' as const,
      primaryContactPerson: 'Rahul Verma',
      contactEmail: 'rahul.verma@novatech-test.example',
      phoneNumber: '9840100002',
      industry: 'Financial Services',
      accountManagerId: sathishEmp._id,
      status: 'active' as const,
      isActive: true,
      portalStatus: 'active' as const,
    },
    {
      clientId: 'CL-TEST-003',
      companyName: 'Meridian Health Systems',
      clientType: 'enterprise' as const,
      primaryContactPerson: 'Priya Nair',
      contactEmail: 'priya.nair@meridian-test.example',
      phoneNumber: '9840100003',
      industry: 'Healthcare',
      accountManagerId: vigneshEmp._id,
      status: 'onboarding' as const,
      isActive: true,
      portalStatus: 'invited' as const,
    },
    {
      clientId: 'CL-TEST-004',
      companyName: 'Horizon Retail Group',
      clientType: 'smb' as const,
      primaryContactPerson: 'Karan Mehta',
      contactEmail: 'karan.mehta@horizon-test.example',
      phoneNumber: '9840100004',
      industry: 'Retail',
      accountManagerId: sathishEmp._id,
      status: 'inactive' as const,
      isActive: false,
      portalStatus: 'disabled' as const,
    },
  ];

  const clientById = new Map<string, typeof Client.prototype>();
  for (const cs of clientSpecs) {
    let client = await Client.findOne({ clientId: cs.clientId });
    if (!client) {
      client = await Client.create({
        clientId: cs.clientId,
        companyName: cs.companyName,
        companyNameNormalized: cs.companyName.toLowerCase(),
        clientType: cs.clientType,
        primaryContactPerson: cs.primaryContactPerson,
        contactEmail: cs.contactEmail,
        phoneCountryCode: '+91',
        phoneNumber: cs.phoneNumber,
        phoneE164: `+91${cs.phoneNumber}`,
        industry: cs.industry,
        billingAddress: {
          line1: '100 Enterprise Park',
          city: 'Chennai',
          state: 'Tamil Nadu',
          country: 'India',
          postalCode: '600001',
        },
        accountManagerId: cs.accountManagerId,
        status: cs.status,
        isActive: cs.isActive,
        notes: `Enterprise test client (${TEST_SEED_TAG})`,
        createdBy: sathishUser._id,
      });
      bump(stats, 'inserted');
    } else {
      bump(stats, 'skipped');
    }
    clientById.set(cs.clientId, client);

    const existingClientUser = await User.findOne({ email: cs.contactEmail });
    if (!existingClientUser) {
      const [cFirst, ...cRest] = cs.primaryContactPerson.split(' ');
      const inviteTokenHash =
        cs.portalStatus === 'invited'
          ? crypto.createHash('sha256').update(`invite-${cs.clientId}`).digest('hex')
          : undefined;
      await User.create({
        email: cs.contactEmail,
        passwordHash: hashedDevPassword,
        firstName: cFirst,
        lastName: cRest.join(' '),
        roles: [clientRoleId],
        clientId: client._id,
        status: cs.portalStatus,
        isActive: cs.portalStatus === 'active',
        mustChangePassword: false,
        inviteTokenHash,
        inviteExpiresAt: cs.portalStatus === 'invited' ? addDays(now, 2) : undefined,
        invitedByUserId: sathishUser._id,
        disabledAt: cs.portalStatus === 'disabled' ? addDays(now, -5) : undefined,
        disabledByUserId: cs.portalStatus === 'disabled' ? vigneshUser._id : undefined,
        disabledReason: cs.portalStatus === 'disabled' ? 'Test disabled client contact' : undefined,
      });
      bump(stats, 'inserted');
    }
  }

  const acmeClient = clientById.get('CL-TEST-001')!;
  const novaClient = clientById.get('CL-TEST-002')!;

  // 4. Projects & Milestones
  const engDept = deptByName.get('Engineering')!;
  const qaDept = deptByName.get('Quality Assurance')!;

  const projectSpecs = [
    {
      code: 'PRJ-HRMS',
      name: 'Enterprise HRMS Implementation',
      description: 'End-to-end HRMS, attendance, and payroll integration for Acme Manufacturing.',
      clientId: acmeClient._id,
      managerId: sathishEmp._id,
      teamLeaderId: velEmp._id,
      memberIds: [velEmp._id, dhineshEmp._id, danielEmp._id],
      departmentId: engDept._id,
      startDate: addDays(now, -35),
      endDate: addDays(now, 30),
      estimatedHours: 160,
      priority: 'high' as const,
      status: 'active' as const,
    },
    {
      code: 'PRJ-PORTAL',
      name: 'Customer Portal Development',
      description: 'Self-service financial client portal with ticket SLA and document sharing.',
      clientId: novaClient._id,
      managerId: sathishEmp._id,
      teamLeaderId: velEmp._id,
      memberIds: [velEmp._id, dhineshEmp._id, danielEmp._id],
      departmentId: engDept._id,
      startDate: addDays(now, -45),
      endDate: addDays(now, -3), // Intentionally delayed for management/PM alerts
      estimatedHours: 120,
      priority: 'critical' as const,
      status: 'active' as const,
    },
    {
      code: 'PRJ-WFM',
      name: 'Internal Workforce Management Enhancement',
      description: 'Internal analytics, EOD automation, and resource utilization enhancements.',
      clientId: null,
      managerId: sathishEmp._id,
      teamLeaderId: velEmp._id,
      memberIds: [velEmp._id, dhineshEmp._id],
      departmentId: engDept._id,
      startDate: addDays(now, -20),
      endDate: addDays(now, 45),
      estimatedHours: 80,
      priority: 'medium' as const,
      status: 'on_hold' as const,
    },
    {
      code: 'PRJ-QA',
      name: 'Quality Assurance Automation',
      description: 'Automated Playwright & Jest regression suite for Acme enterprise releases.',
      clientId: acmeClient._id,
      managerId: sathishEmp._id,
      teamLeaderId: velEmp._id,
      memberIds: [danielEmp._id, dhineshEmp._id],
      departmentId: qaDept._id,
      startDate: addDays(now, -60),
      endDate: addDays(now, -10),
      actualCompletionDate: addDays(now, -10),
      estimatedHours: 60,
      priority: 'medium' as const,
      status: 'completed' as const,
    },
  ];

  const projByCode = new Map<string, typeof Project.prototype>();
  for (const ps of projectSpecs) {
    let proj = await Project.findOne({ code: ps.code });
    if (!proj) {
      proj = await Project.create({
        ...ps,
        excludeCancelledInProgress: true,
        autoCompleteOn100: false,
      });
      bump(stats, 'inserted');
    } else {
      bump(stats, 'skipped');
    }
    projByCode.set(ps.code, proj);
  }

  const prjHrms = projByCode.get('PRJ-HRMS')!;
  const prjPortal = projByCode.get('PRJ-PORTAL')!;
  const prjWfm = projByCode.get('PRJ-WFM')!;
  const prjQa = projByCode.get('PRJ-QA')!;

  const milestoneSpecs = [
    { projectId: prjHrms._id, title: 'Core Employee & Dept Sync', dueDate: addDays(now, -10), status: 'completed' as const, order: 1, completedAt: addDays(now, -11) },
    { projectId: prjHrms._id, title: 'Attendance & Leave Rollout', dueDate: addDays(now, 10), status: 'in_progress' as const, order: 2 },
    { projectId: prjPortal._id, title: 'Client SSO & Portal Beta', dueDate: addDays(now, -5), status: 'delayed' as const, order: 1 },
    { projectId: prjPortal._id, title: 'Production Cutover', dueDate: addDays(now, 7), status: 'pending' as const, order: 2 },
    { projectId: prjQa._id, title: 'Full Regression Sign-off', dueDate: addDays(now, -12), status: 'completed' as const, order: 1, completedAt: addDays(now, -12) },
  ];
  for (const ms of milestoneSpecs) {
    const exists = await ProjectMilestone.exists({ projectId: ms.projectId, title: ms.title });
    if (!exists) {
      await ProjectMilestone.create({ ...ms, clientVisible: true, createdBy: sathishUser._id });
      bump(stats, 'inserted');
    }
  }

  // 5. Project Assignments (includes Dhinesh > 100% over-allocation scenario & completed assignment)
  const assignmentSpecs = [
    { projectId: prjHrms._id, employeeId: velEmp._id, assignedRole: 'Team Leader', allocationPercentage: 40, estimatedWorkingHours: 60, status: 'active' as const, startDate: addDays(now, -35), expectedEndDate: addDays(now, 30) },
    { projectId: prjHrms._id, employeeId: dhineshEmp._id, assignedRole: 'Full-Stack Developer', allocationPercentage: 70, estimatedWorkingHours: 110, status: 'active' as const, startDate: addDays(now, -35), expectedEndDate: addDays(now, 30) },
    { projectId: prjHrms._id, employeeId: danielEmp._id, assignedRole: 'QA Engineer', allocationPercentage: 50, estimatedWorkingHours: 60, status: 'active' as const, startDate: addDays(now, -30), expectedEndDate: addDays(now, 30) },
    { projectId: prjPortal._id, employeeId: dhineshEmp._id, assignedRole: 'Full-Stack Developer', allocationPercentage: 50, estimatedWorkingHours: 70, status: 'active' as const, startDate: addDays(now, -40), expectedEndDate: addDays(now, 5) },
    { projectId: prjPortal._id, employeeId: danielEmp._id, assignedRole: 'QA Engineer', allocationPercentage: 40, estimatedWorkingHours: 50, status: 'active' as const, startDate: addDays(now, -40), expectedEndDate: addDays(now, 5) },
    { projectId: prjWfm._id, employeeId: sathishEmp._id, assignedRole: 'Project Manager', allocationPercentage: 25, estimatedWorkingHours: 30, status: 'paused' as const, startDate: addDays(now, -20), expectedEndDate: addDays(now, 45) },
    { projectId: prjQa._id, employeeId: danielEmp._id, assignedRole: 'Lead QA', allocationPercentage: 100, estimatedWorkingHours: 60, status: 'completed' as const, startDate: addDays(now, -60), expectedEndDate: addDays(now, -10), actualEndDate: addDays(now, -10) },
  ];
  for (const asg of assignmentSpecs) {
    const exists = await ProjectAssignment.exists({
      projectId: asg.projectId,
      employeeId: asg.employeeId,
      status: asg.status,
    });
    if (!exists) {
      await ProjectAssignment.create({
        ...asg,
        assignedBy: sathishUser._id,
        responsibilities: `${asg.assignedRole} deliverables (${TEST_SEED_TAG})`,
        history: [{ action: 'created', newAllocation: asg.allocationPercentage, newStatus: asg.status, changedBy: sathishUser._id, changedAt: now }],
      });
      bump(stats, 'inserted');
    }
  }

  // 6. Tasks + Append-only TaskStatusHistory + Project Progress Recalculation
  const taskSpecs = [
    // PRJ-HRMS (4 tasks: 2 completed, 1 in_progress, 1 todo)
    { projectId: prjHrms._id, title: 'HRMS: Implement Employee Master API', assigneeId: dhineshEmp._id, status: 'completed' as const, priority: 'high' as const, dueDate: addDays(now, -12), completedAt: addDays(now, -13), estimatedHours: 16, actualHours: 15 },
    { projectId: prjHrms._id, title: 'HRMS: Verify Leave Balance Ledger QA', assigneeId: danielEmp._id, status: 'completed' as const, priority: 'medium' as const, dueDate: addDays(now, -5), completedAt: addDays(now, -6), estimatedHours: 12, actualHours: 11 },
    { projectId: prjHrms._id, title: 'HRMS: Build Attendance Shift Rules UI', assigneeId: dhineshEmp._id, status: 'in_progress' as const, priority: 'high' as const, dueDate: addDays(now, 6), estimatedHours: 20, actualHours: 8 },
    { projectId: prjHrms._id, title: 'HRMS: End-to-End Regression Checklist', assigneeId: danielEmp._id, status: 'todo' as const, priority: 'medium' as const, dueDate: addDays(now, 14), estimatedHours: 10 },
    // PRJ-PORTAL (4 tasks: 1 completed, 1 in_review overdue, 1 in_progress overdue, 1 todo)
    { projectId: prjPortal._id, title: 'Portal: Client Auth & Tenant Isolation', assigneeId: dhineshEmp._id, status: 'completed' as const, priority: 'urgent' as const, dueDate: addDays(now, -15), completedAt: addDays(now, -15), estimatedHours: 18, actualHours: 19 },
    { projectId: prjPortal._id, title: 'Portal: SLA Countdown & Ticket Comments', assigneeId: dhineshEmp._id, status: 'in_review' as const, priority: 'high' as const, dueDate: addDays(now, -2), estimatedHours: 16, actualHours: 14 },
    { projectId: prjPortal._id, title: 'Portal: Cross-Browser Document Download QA', assigneeId: danielEmp._id, status: 'in_progress' as const, priority: 'urgent' as const, dueDate: addDays(now, -1), estimatedHours: 12, actualHours: 6 },
    { projectId: prjPortal._id, title: 'Portal: UAT Sign-off Preparation', assigneeId: velEmp._id, status: 'todo' as const, priority: 'medium' as const, dueDate: addDays(now, 5), estimatedHours: 8 },
    // PRJ-WFM (3 tasks)
    { projectId: prjWfm._id, title: 'WFM: Executive KPI Aggregation Design', assigneeId: velEmp._id, status: 'completed' as const, priority: 'medium' as const, dueDate: addDays(now, -8), completedAt: addDays(now, -8), estimatedHours: 10, actualHours: 9 },
    { projectId: prjWfm._id, title: 'WFM: Drill-down Filter Sync', assigneeId: dhineshEmp._id, status: 'in_progress' as const, priority: 'low' as const, dueDate: addDays(now, 15), estimatedHours: 14 },
    { projectId: prjWfm._id, title: 'WFM: Performance Benchmark Suite', assigneeId: danielEmp._id, status: 'todo' as const, priority: 'low' as const, dueDate: addDays(now, 20), estimatedHours: 10 },
    // PRJ-QA (3 tasks - all completed -> 100% via projectProgressService)
    { projectId: prjQa._id, title: 'QA: Playwright Auth & RBAC Spec', assigneeId: danielEmp._id, status: 'completed' as const, priority: 'high' as const, dueDate: addDays(now, -25), completedAt: addDays(now, -26), estimatedHours: 20, actualHours: 18 },
    { projectId: prjQa._id, title: 'QA: API Contract Regression Pack', assigneeId: danielEmp._id, status: 'completed' as const, priority: 'high' as const, dueDate: addDays(now, -18), completedAt: addDays(now, -18), estimatedHours: 20, actualHours: 20 },
    { projectId: prjQa._id, title: 'QA: CI Pipeline Nightly Trigger', assigneeId: dhineshEmp._id, status: 'completed' as const, priority: 'medium' as const, dueDate: addDays(now, -12), completedAt: addDays(now, -12), estimatedHours: 12, actualHours: 10 },
  ];

  const taskByTitle = new Map<string, typeof Task.prototype>();
  for (const ts of taskSpecs) {
    let task = await Task.findOne({ projectId: ts.projectId, title: ts.title });
    if (!task) {
      task = await Task.create({
        ...ts,
        description: `${ts.title} — ${TEST_SEED_TAG}`,
        reporterId: velEmp._id,
        createdBy: sathishUser._id,
        assignedBy: velEmp._id,
        collaboratorIds: [velEmp._id],
        tags: ['enterprise-seed'],
      });
      bump(stats, 'inserted');
      await TaskStatusHistory.create({
        taskId: task._id,
        projectId: ts.projectId,
        changedByUserId: velUser._id,
        changedByEmployeeId: velEmp._id,
        previousStatus: null,
        newStatus: 'todo',
        reason: 'Initial task creation during sprint planning',
        changedAt: addDays(now, -20),
      });
      if (ts.status !== 'todo') {
        await TaskStatusHistory.create({
          taskId: task._id,
          projectId: ts.projectId,
          changedByUserId: velUser._id,
          changedByEmployeeId: velEmp._id,
          previousStatus: 'todo',
          newStatus: ts.status,
          reason: `Progressed to ${ts.status} after verification`,
          changedAt: addDays(now, -3),
        });
      }
    } else {
      bump(stats, 'skipped');
    }
    taskByTitle.set(ts.title, task);
  }

  for (const p of [prjHrms, prjPortal, prjWfm, prjQa]) {
    await projectProgressService.recalculate(String(p._id));
  }

  // 7. Tickets (open overdue SLA, in_progress with internal + client comments, waiting, resolved)
  const ticketSpecs = [
    {
      ticketId: 'TK-TEST-001',
      subject: 'SSO Login redirect timeout on Production Portal',
      description: 'Enterprise users experience intermittent 504 during SAML callback.',
      category: 'bug' as const,
      priority: 'critical' as const,
      projectId: prjPortal._id,
      clientId: novaClient._id,
      raisedByUserId: sathishUser._id,
      raisedByType: 'client' as const,
      assignedEmployeeId: dhineshEmp._id,
      assignedTeam: 'Engineering',
      status: 'open' as const,
      dueDate: addDays(now, -2),
      slaMinutes: 240,
      slaDueAt: addDays(now, -2),
      escalated: true,
      escalatedAt: addDays(now, -1),
      escalationReason: 'Exceeded 4-hour critical SLA',
    },
    {
      ticketId: 'TK-TEST-002',
      subject: 'Add bulk CSV export for monthly attendance report',
      description: 'HR needs department column included in monthly CSV downloads.',
      category: 'feature' as const,
      priority: 'high' as const,
      projectId: prjHrms._id,
      clientId: acmeClient._id,
      raisedByUserId: sathishUser._id,
      raisedByType: 'management' as const,
      assignedEmployeeId: dhineshEmp._id,
      assignedTeam: 'Engineering',
      status: 'in_progress' as const,
      dueDate: addDays(now, 4),
      slaMinutes: 1440,
      slaDueAt: addDays(now, 4),
      comments: [
        { body: 'Investigating column mapping in report service.', isInternal: true, authorUserId: dhineshUser._id, createdAt: addDays(now, -1) },
        { body: 'We are implementing the requested department column and will share an update tomorrow.', isInternal: false, authorUserId: sathishUser._id, createdAt: now },
      ],
    },
    {
      ticketId: 'TK-TEST-003',
      subject: 'Staging QA database refresh request',
      description: 'Need anonymized staging snapshot for regression testing.',
      category: 'access' as const,
      priority: 'medium' as const,
      projectId: prjPortal._id,
      clientId: novaClient._id,
      raisedByUserId: danielUser._id,
      raisedByType: 'employee' as const,
      assignedEmployeeId: velEmp._id,
      assignedTeam: 'Engineering',
      status: 'waiting_for_response' as const,
      dueDate: addDays(now, 2),
      slaMinutes: 1440,
      slaDueAt: addDays(now, 2),
    },
    {
      ticketId: 'TK-TEST-004',
      subject: 'Nightly Playwright report artifact retention',
      description: 'Configure 30-day retention for HTML test reports.',
      category: 'infrastructure' as const,
      priority: 'low' as const,
      projectId: prjQa._id,
      clientId: acmeClient._id,
      raisedByUserId: danielUser._id,
      raisedByType: 'employee' as const,
      assignedEmployeeId: danielEmp._id,
      assignedTeam: 'Quality Assurance',
      status: 'resolved' as const,
      dueDate: addDays(now, -4),
      slaMinutes: 2880,
      slaDueAt: addDays(now, -4),
      resolutionDetails: 'Configured 30-day retention policy in CI artifact store.',
      resolvedAt: addDays(now, -5),
    },
  ];
  for (const tks of ticketSpecs) {
    const exists = await Ticket.exists({ ticketId: tks.ticketId });
    if (!exists) {
      await Ticket.create({
        ...tks,
        history: [{ action: 'created', toStatus: tks.status, toPriority: tks.priority, note: TEST_SEED_TAG, actorUserId: tks.raisedByUserId, actorAt: addDays(now, -3) }],
      });
      bump(stats, 'inserted');
    }
  }

  // 8. Holidays, Leave Types, Leave Balances + Transactions, Attendance, Leave Requests
  const holidaySpecs = [
    { name: 'Republic Day', dateKey: `${currentYear}-01-26`, type: 'national' as const, isOptional: false },
    { name: 'Independence Day', dateKey: `${currentYear}-08-15`, type: 'national' as const, isOptional: false },
    { name: 'WorkSphere Foundation Day', dateKey: `${currentYear}-11-18`, type: 'company' as const, isOptional: false },
    { name: 'Winter Optional Holiday', dateKey: `${currentYear}-12-24`, type: 'optional' as const, isOptional: true },
  ];
  const holidayKeys = new Set<string>();
  for (const hs of holidaySpecs) {
    holidayKeys.add(hs.dateKey);
    const exists = await Holiday.exists({ dateKey: hs.dateKey, name: hs.name });
    if (!exists) {
      await Holiday.create({
        ...hs,
        date: new Date(`${hs.dateKey}T00:00:00.000Z`),
        year: currentYear,
        isPaid: true,
        status: 'active',
        createdBy: vigneshUser._id,
      });
      bump(stats, 'inserted');
    }
  }

  const leaveTypeDefs = [
    { name: 'Annual Leave', code: 'ANNUAL', defaultDaysPerYear: 18, unit: 'days' as const },
    { name: 'Sick Leave', code: 'SICK', defaultDaysPerYear: 10, unit: 'days' as const },
    { name: 'Casual Leave', code: 'CASUAL', defaultDaysPerYear: 6, unit: 'days' as const },
  ];
  const leaveTypeByCode = new Map<string, typeof LeaveType.prototype>();
  for (const ltd of leaveTypeDefs) {
    let lt = await LeaveType.findOne({ code: ltd.code });
    if (!lt) {
      lt = await LeaveType.create({ ...ltd, isPaid: true, isActive: true });
      bump(stats, 'inserted');
    }
    leaveTypeByCode.set(ltd.code, lt);
  }
  const annualLt = leaveTypeByCode.get('ANNUAL')!;
  const sickLt = leaveTypeByCode.get('SICK')!;
  const casualLt = leaveTypeByCode.get('CASUAL')!;

  // Ensure leave balances + allocation transactions for all 5 employees
  for (const emp of [vigneshEmp, sathishEmp, velEmp, dhineshEmp, danielEmp]) {
    for (const lt of [annualLt, sickLt, casualLt]) {
      let bal = await EmployeeLeaveBalance.findOne({
        employeeId: emp._id,
        leaveTypeId: lt._id,
        year: currentYear,
      });
      if (!bal) {
        bal = await EmployeeLeaveBalance.create({
          employeeId: emp._id,
          leaveTypeId: lt._id,
          year: currentYear,
          openingDays: lt.defaultDaysPerYear,
          allocatedDays: lt.defaultDaysPerYear,
          monthlyCreditedDays: 0,
          usedDays: 0,
          pendingDays: 0,
          carryForwardDays: 0,
          unit: 'days',
          version: 1,
        });
        await LeaveBalanceTransaction.create({
          employeeId: emp._id,
          leaveTypeId: lt._id,
          balanceId: bal._id,
          year: currentYear,
          type: 'allocate',
          unit: 'days',
          amount: lt.defaultDaysPerYear,
          balanceAfter: { allocated: lt.defaultDaysPerYear, carryForward: 0, used: 0, pending: 0 },
          actorUserId: vigneshUser._id,
          reason: `Annual allocation (${TEST_SEED_TAG})`,
          idempotencyKey: `ws-test-alloc:${emp.employeeCode}:${lt.code}:${currentYear}`,
        });
        bump(stats, 'inserted');
      }
    }
  }

  // Leave requests (approved, pending, rejected, cancelled)
  const approvedLeaveReason = `Family function (${TEST_SEED_TAG})`;
  let approvedLeave = await LeaveRequest.findOne({ employeeId: dhineshEmp._id, reason: approvedLeaveReason });
  if (!approvedLeave) {
    approvedLeave = await LeaveRequest.create({
      employeeId: dhineshEmp._id,
      leaveTypeId: casualLt._id,
      startDate: addDays(now, -14),
      endDate: addDays(now, -14),
      totalDays: 1,
      unit: 'days',
      balanceYear: currentYear,
      reason: approvedLeaveReason,
      status: 'approved',
      reviewerId: velEmp._id,
      reviewedByUserId: velUser._id,
      reviewedAt: addDays(now, -15),
      reviewComment: 'Approved by Team Leader',
    });
    const bal = await EmployeeLeaveBalance.findOne({ employeeId: dhineshEmp._id, leaveTypeId: casualLt._id, year: currentYear });
    if (bal) {
      bal.usedDays += 1;
      await bal.save();
      await LeaveBalanceTransaction.create({
        employeeId: dhineshEmp._id,
        leaveTypeId: casualLt._id,
        balanceId: bal._id,
        year: currentYear,
        leaveRequestId: approvedLeave._id,
        type: 'deduct',
        unit: 'days',
        amount: -1,
        balanceAfter: { allocated: bal.allocatedDays, carryForward: 0, used: bal.usedDays, pending: bal.pendingDays },
        actorUserId: velUser._id,
        reason: approvedLeaveReason,
        idempotencyKey: `ws-test-deduct:${String(approvedLeave._id)}`,
      });
    }
    bump(stats, 'inserted');
  }

  const pendingLeaveReason = `Medical checkup (${TEST_SEED_TAG})`;
  if (!(await LeaveRequest.exists({ employeeId: danielEmp._id, reason: pendingLeaveReason }))) {
    const reqDoc = await LeaveRequest.create({
      employeeId: danielEmp._id,
      leaveTypeId: sickLt._id,
      startDate: addDays(now, 3),
      endDate: addDays(now, 3),
      totalDays: 1,
      unit: 'days',
      balanceYear: currentYear,
      reason: pendingLeaveReason,
      status: 'pending',
    });
    const bal = await EmployeeLeaveBalance.findOne({ employeeId: danielEmp._id, leaveTypeId: sickLt._id, year: currentYear });
    if (bal) {
      bal.pendingDays += 1;
      await bal.save();
      await LeaveBalanceTransaction.create({
        employeeId: danielEmp._id,
        leaveTypeId: sickLt._id,
        balanceId: bal._id,
        year: currentYear,
        leaveRequestId: reqDoc._id,
        type: 'reserve',
        unit: 'days',
        amount: 1,
        balanceAfter: { allocated: bal.allocatedDays, carryForward: 0, used: bal.usedDays, pending: bal.pendingDays },
        actorUserId: danielUser._id,
        reason: pendingLeaveReason,
        idempotencyKey: `ws-test-reserve:${String(reqDoc._id)}`,
      });
    }
    bump(stats, 'inserted');
  }

  const rejectedLeaveReason = `Release freeze day off (${TEST_SEED_TAG})`;
  if (!(await LeaveRequest.exists({ employeeId: dhineshEmp._id, reason: rejectedLeaveReason }))) {
    await LeaveRequest.create({
      employeeId: dhineshEmp._id,
      leaveTypeId: annualLt._id,
      startDate: addDays(now, 1),
      endDate: addDays(now, 2),
      totalDays: 2,
      unit: 'days',
      balanceYear: currentYear,
      reason: rejectedLeaveReason,
      status: 'rejected',
      reviewerId: sathishEmp._id,
      reviewedByUserId: sathishUser._id,
      reviewedAt: now,
      reviewComment: 'Release window active; reschedule to next week',
    });
    bump(stats, 'inserted');
  }

  // Attendance across last 20 working days (present, late, half_day, absent, missing_checkout)
  const approvedLeaveDateKey = toDateKey(addDays(now, -14));
  for (let offset = 22; offset >= 0; offset -= 1) {
    const dayDate = addDays(now, -offset);
    if (isWeekend(dayDate)) continue;
    const dKey = toDateKey(dayDate);
    if (holidayKeys.has(dKey)) continue;

    for (const emp of [vigneshEmp, sathishEmp, velEmp, dhineshEmp, danielEmp]) {
      if (emp.employeeCode === 'IV-1201' && dKey === approvedLeaveDateKey) {
        continue; // Approved leave day — do not record as absent
      }
      const exists = await Attendance.exists({ employeeId: emp._id, dateKey: dKey });
      if (exists) continue;

      const checkInAt = new Date(`${dKey}T04:00:00.000Z`); // 09:30 IST
      let status: 'present' | 'late' | 'half_day' | 'absent' = 'present';
      let isLate = false;
      let lateMinutes = 0;
      let checkOutAt: Date | undefined = new Date(`${dKey}T13:00:00.000Z`);
      let workingMinutes = 540;

      if (offset === 0 && emp.employeeCode === 'IV-1201') {
        // Missing check-out scenario for today
        checkOutAt = undefined;
        workingMinutes = 0;
      } else if (offset === 2 && emp.employeeCode === 'IV-1203') {
        status = 'late';
        isLate = true;
        lateMinutes = 35;
      } else if (offset === 5 && emp.employeeCode === 'IV-1203') {
        status = 'half_day';
        workingMinutes = 240;
        checkOutAt = new Date(`${dKey}T08:00:00.000Z`);
      } else if (offset === 8 && emp.employeeCode === 'IV-1204') {
        status = 'absent';
        workingMinutes = 0;
        checkOutAt = undefined;
      }

      await Attendance.create({
        employeeId: emp._id,
        dateKey: dKey,
        checkInAt,
        checkOutAt,
        workingMinutes,
        status,
        isLate,
        lateMinutes,
        notes: offset === 0 && emp.employeeCode === 'IV-1201' ? 'Currently checked in' : undefined,
      });
      bump(stats, 'inserted');
    }
  }

  // 9. Time Entries + Active Timer + Weekly Timesheets (reconciled!)
  const hrmsTask1 = taskByTitle.get('HRMS: Build Attendance Shift Rules UI')!;
  const portalTask1 = taskByTitle.get('Portal: SLA Countdown & Ticket Comments')!;
  const qaTask1 = taskByTitle.get('Portal: Cross-Browser Document Download QA')!;

  const teSpecs = [
    { key: 'ws-te-dh-1', emp: dhineshEmp, usr: dhineshUser, proj: prjHrms, task: hrmsTask1, daysAgo: 8, mins: 240, billable: true, source: 'timer' as const, approval: 'approved' as const, desc: 'Shift rules form & validation' },
    { key: 'ws-te-dh-2', emp: dhineshEmp, usr: dhineshUser, proj: prjPortal, task: portalTask1, daysAgo: 7, mins: 180, billable: true, source: 'manual' as const, approval: 'approved' as const, desc: 'Ticket comment thread API' },
    { key: 'ws-te-dh-3', emp: dhineshEmp, usr: dhineshUser, proj: prjWfm, task: taskByTitle.get('WFM: Drill-down Filter Sync')!, daysAgo: 2, mins: 150, billable: false, source: 'timer' as const, approval: 'pending' as const, desc: 'Internal dashboard filter sync' },
    { key: 'ws-te-da-1', emp: danielEmp, usr: danielUser, proj: prjPortal, task: qaTask1, daysAgo: 8, mins: 210, billable: true, source: 'timer' as const, approval: 'approved' as const, desc: 'Cross-browser document QA' },
    { key: 'ws-te-da-2', emp: danielEmp, usr: danielUser, proj: prjHrms, task: taskByTitle.get('HRMS: End-to-End Regression Checklist')!, daysAgo: 1, mins: 120, billable: false, source: 'manual' as const, approval: 'rejected' as const, desc: 'Checklist draft (needs task ref update)' },
  ];

  const teByKey = new Map<string, typeof TimeEntry.prototype>();
  for (const tes of teSpecs) {
    let te = await TimeEntry.findOne({ clientRequestId: tes.key });
    if (!te) {
      const d = addDays(now, -tes.daysAgo);
      const dKey = toDateKey(d);
      const startTime = new Date(`${dKey}T05:00:00.000Z`);
      const endTime = new Date(startTime.getTime() + tes.mins * 60_000);
      te = await TimeEntry.create({
        employeeId: tes.emp._id,
        userId: tes.usr._id,
        projectId: tes.proj._id,
        taskId: tes.task._id,
        dateKey: dKey,
        startTime,
        endTime,
        durationMinutes: tes.mins,
        breakMinutes: 15,
        description: tes.desc,
        billable: tes.billable,
        entrySource: tes.source,
        approvalStatus: tes.approval,
        approvedBy: tes.approval === 'approved' ? velUser._id : undefined,
        approvedAt: tes.approval === 'approved' ? now : undefined,
        rejectionReason: tes.approval === 'rejected' ? 'Please attach QA test run link' : undefined,
        clientRequestId: tes.key,
      });
      bump(stats, 'inserted');
    }
    teByKey.set(tes.key, te);
  }

  // Active timer for Dhinesh
  if (!(await ActiveTimer.exists({ employeeId: dhineshEmp._id }))) {
    await ActiveTimer.create({
      employeeId: dhineshEmp._id,
      userId: dhineshUser._id,
      projectId: prjHrms._id,
      taskId: hrmsTask1._id,
      description: 'Implementing shift exception validation',
      billable: true,
      startedAt: new Date(now.getTime() - 45 * 60_000),
      status: 'running',
      lastResumedAt: new Date(now.getTime() - 45 * 60_000),
      clientRequestId: 'ws-test-active-timer-dh',
    });
    bump(stats, 'inserted');
  }

  // Timesheets linked to time entries
  const prevWeekStart = toDateKey(addDays(now, -10));
  const prevWeekEnd = toDateKey(addDays(now, -4));
  const curWeekStart = toDateKey(addDays(now, -3));
  const curWeekEnd = todayKey;

  const dhTe1 = teByKey.get('ws-te-dh-1')!;
  const dhTe2 = teByKey.get('ws-te-dh-2')!;
  const dhTe3 = teByKey.get('ws-te-dh-3')!;
  const daTe1 = teByKey.get('ws-te-da-1')!;
  const daTe2 = teByKey.get('ws-te-da-2')!;

  const tsSpecs = [
    {
      employeeId: dhineshEmp._id,
      userId: dhineshUser._id,
      reportingManagerId: velEmp._id,
      periodStart: prevWeekStart,
      periodEnd: prevWeekEnd,
      timeEntryIds: [dhTe1._id, dhTe2._id],
      totalMinutes: 420,
      billableMinutes: 420,
      nonBillableMinutes: 0,
      status: 'approved' as const,
      projectBreakdown: [
        { projectId: prjHrms._id, projectName: prjHrms.name, projectCode: prjHrms.code, minutes: 240, billableMinutes: 240 },
        { projectId: prjPortal._id, projectName: prjPortal.name, projectCode: prjPortal.code, minutes: 180, billableMinutes: 180 },
      ],
    },
    {
      employeeId: dhineshEmp._id,
      userId: dhineshUser._id,
      reportingManagerId: velEmp._id,
      periodStart: curWeekStart,
      periodEnd: curWeekEnd,
      timeEntryIds: [dhTe3._id],
      totalMinutes: 150,
      billableMinutes: 0,
      nonBillableMinutes: 150,
      status: 'submitted' as const,
      projectBreakdown: [
        { projectId: prjWfm._id, projectName: prjWfm.name, projectCode: prjWfm.code, minutes: 150, billableMinutes: 0 },
      ],
    },
    {
      employeeId: danielEmp._id,
      userId: danielUser._id,
      reportingManagerId: velEmp._id,
      periodStart: prevWeekStart,
      periodEnd: prevWeekEnd,
      timeEntryIds: [daTe1._id],
      totalMinutes: 210,
      billableMinutes: 210,
      nonBillableMinutes: 0,
      status: 'resubmitted' as const,
      projectBreakdown: [
        { projectId: prjPortal._id, projectName: prjPortal.name, projectCode: prjPortal.code, minutes: 210, billableMinutes: 210 },
      ],
    },
    {
      employeeId: danielEmp._id,
      userId: danielUser._id,
      reportingManagerId: velEmp._id,
      periodStart: curWeekStart,
      periodEnd: curWeekEnd,
      timeEntryIds: [daTe2._id],
      totalMinutes: 120,
      billableMinutes: 0,
      nonBillableMinutes: 120,
      status: 'rejected' as const,
      rejectionReason: 'Attach regression execution ID',
      projectBreakdown: [
        { projectId: prjHrms._id, projectName: prjHrms.name, projectCode: prjHrms.code, minutes: 120, billableMinutes: 0 },
      ],
    },
  ];
  for (const tss of tsSpecs) {
    const exists = await Timesheet.exists({
      employeeId: tss.employeeId,
      periodStart: tss.periodStart,
      periodEnd: tss.periodEnd,
    });
    if (!exists) {
      await Timesheet.create({
        ...tss,
        periodType: 'weekly',
        submittedAt: addDays(now, -1),
        reviewedBy: tss.status === 'approved' || tss.status === 'rejected' ? velUser._id : undefined,
        reviewedAt: tss.status === 'approved' || tss.status === 'rejected' ? now : undefined,
        notes: TEST_SEED_TAG,
        approvalHistory: [{ action: 'submitted', actorUserId: tss.userId, actorAt: addDays(now, -1) }],
      });
      bump(stats, 'inserted');
    }
  }

  // 10. Team Chat (project + task conversations, messages, reactions) & Meetings
  let hrmsConv = await Conversation.findOne({ projectId: prjHrms._id, conversationType: 'project' });
  if (!hrmsConv) {
    hrmsConv = await Conversation.create({
      conversationType: 'project',
      projectId: prjHrms._id,
      title: `${prjHrms.code} · ${prjHrms.name}`,
    });
    bump(stats, 'inserted');
  }
  for (const u of [sathishUser, velUser, dhineshUser, danielUser]) {
    if (!(await ConversationMember.exists({ conversationId: hrmsConv._id, userId: u._id }))) {
      await ConversationMember.create({ conversationId: hrmsConv._id, userId: u._id, membershipStatus: 'active' });
    }
  }
  const msg1Text = 'Team, please ensure all HRMS shift validation edge cases are tested before Friday.';
  let msg1 = await Message.findOne({ conversationId: hrmsConv._id, content: msg1Text });
  if (!msg1) {
    msg1 = await Message.create({
      conversationId: hrmsConv._id,
      senderId: velUser._id,
      messageType: 'text',
      content: msg1Text,
    });
    await Message.create({
      conversationId: hrmsConv._id,
      senderId: dhineshUser._id,
      messageType: 'text',
      content: '@Velmurugan S API & UI validation updates are pushed and ready for QA.',
      replyToMessageId: msg1._id,
    });
    bump(stats, 'inserted');
  }
  for (const rSpec of [
    { userId: dhineshUser._id, emoji: '👍' as const },
    { userId: danielUser._id, emoji: '🔥' as const },
  ]) {
    if (!(await MessageReaction.exists({ messageId: msg1._id, userId: rSpec.userId }))) {
      await MessageReaction.create({
        conversationId: hrmsConv._id,
        messageId: msg1._id,
        userId: rSpec.userId,
        emoji: rSpec.emoji,
      });
    }
  }

  const meetingSpecs = [
    {
      title: 'HRMS Sprint 4 Review & Demo',
      meetingType: 'sprint_planning' as const,
      projectId: prjHrms._id,
      organizerUserId: sathishUser._id,
      startTime: addDays(now, 1),
      endTime: new Date(addDays(now, 1).getTime() + 60 * 60_000),
      locationOrLink: 'https://meet.worksphere.local/hrms-sprint-4',
      agenda: 'Review attendance shift rules, leave ledger QA, and client demo readiness.',
      status: 'scheduled' as const,
      participants: [
        { userId: sathishUser._id, attendanceStatus: 'accepted' as const },
        { userId: velUser._id, attendanceStatus: 'accepted' as const },
        { userId: dhineshUser._id, attendanceStatus: 'invited' as const },
        { userId: danielUser._id, attendanceStatus: 'invited' as const },
      ],
    },
    {
      title: 'Executive Portfolio Sync',
      meetingType: 'client_review' as const,
      projectId: prjPortal._id,
      organizerUserId: vigneshUser._id,
      startTime: addDays(now, -2),
      endTime: new Date(addDays(now, -2).getTime() + 45 * 60_000),
      locationOrLink: 'Board Room A',
      agenda: 'Review delayed portal milestones and SLA escalation TK-TEST-001.',
      notes: 'Prioritize SAML callback fix and cross-browser QA.',
      status: 'completed' as const,
      actionItems: [
        { title: 'Resolve SAML timeout on portal', assigneeEmployeeId: dhineshEmp._id, status: 'in_progress' as const },
        { title: 'Complete cross-browser regression', assigneeEmployeeId: danielEmp._id, status: 'pending' as const },
      ],
      participants: [
        { userId: vigneshUser._id, attendanceStatus: 'attended' as const },
        { userId: sathishUser._id, attendanceStatus: 'attended' as const },
      ],
    },
  ];
  for (const ms of meetingSpecs) {
    const exists = await Meeting.exists({ title: ms.title });
    if (!exists) {
      await Meeting.create({
        ...ms,
        history: [{ action: 'created', note: TEST_SEED_TAG, actorUserId: ms.organizerUserId, actorAt: now }],
      });
      bump(stats, 'inserted');
    }
  }

  // 11. Project Repository (real local test files in uploads/projects/)
  const uploadDir = path.resolve(process.cwd(), 'uploads', 'projects');
  fs.mkdirSync(uploadDir, { recursive: true });
  const prdFile = 'ws-test-hrms-prd.txt';
  const specFile = 'ws-test-portal-spec.txt';
  fs.writeFileSync(path.join(uploadDir, prdFile), 'WorkSphere Enterprise HRMS PRD (Test Document)\n');
  fs.writeFileSync(path.join(uploadDir, specFile), 'NovaTech Customer Portal Technical Spec v2 (Test Document)\n');

  let hrmsFolder = await ProjectFolder.findOne({ projectId: prjHrms._id, name: 'Specifications' });
  if (!hrmsFolder) {
    hrmsFolder = await ProjectFolder.create({
      projectId: prjHrms._id,
      name: 'Specifications',
      createdBy: sathishUser._id,
    });
  }
  const docSpecs = [
    {
      projectId: prjHrms._id,
      folderId: hrmsFolder._id,
      name: 'HRMS Functional Requirements.txt',
      description: 'Internal functional specification',
      fileUrl: `/uploads/projects/${prdFile}`,
      mimeType: 'text/plain',
      sizeBytes: 52,
      currentVersion: 1,
      versions: [{ version: 1, fileUrl: `/uploads/projects/${prdFile}`, mimeType: 'text/plain', sizeBytes: 52, note: 'Initial draft', uploadedBy: sathishUser._id, uploadedAt: now }],
      clientVisible: false,
      ownerUserId: sathishUser._id,
    },
    {
      projectId: prjPortal._id,
      folderId: null,
      name: 'Customer Portal Architecture Spec.txt',
      description: 'Client-shared technical architecture',
      fileUrl: `/uploads/projects/${specFile}`,
      mimeType: 'text/plain',
      sizeBytes: 58,
      currentVersion: 2,
      versions: [
        { version: 1, fileUrl: `/uploads/projects/${specFile}`, mimeType: 'text/plain', sizeBytes: 58, note: 'Initial upload', uploadedBy: velUser._id, uploadedAt: addDays(now, -10) },
        { version: 2, fileUrl: `/uploads/projects/${specFile}`, mimeType: 'text/plain', sizeBytes: 58, note: 'Added SSO flow', uploadedBy: velUser._id, uploadedAt: addDays(now, -2) },
      ],
      clientVisible: true,
      ownerUserId: velUser._id,
    },
  ];
  for (const ds of docSpecs) {
    if (!(await ProjectDocument.exists({ projectId: ds.projectId, name: ds.name }))) {
      await ProjectDocument.create(ds);
      bump(stats, 'inserted');
    }
  }

  // 12. Reimbursements (submitted, approved+unpaid, rejected, paid)
  const reimbSpecs = [
    { reimbursementId: 'RMB-TEST-001', emp: dhineshEmp, usr: dhineshUser, proj: prjHrms, category: 'internet' as const, amount: 1499, description: 'Fiber internet backup for release support', status: 'submitted' as const, paymentStatus: 'unpaid' as const },
    { reimbursementId: 'RMB-TEST-002', emp: sathishEmp, usr: sathishUser, proj: prjPortal, category: 'travel' as const, amount: 4850, description: 'Client review travel expenses', status: 'approved' as const, paymentStatus: 'unpaid' as const },
    { reimbursementId: 'RMB-TEST-003', emp: danielEmp, usr: danielUser, proj: prjQa, category: 'office_supplies' as const, amount: 2200, description: 'USB test device cables', status: 'paid' as const, paymentStatus: 'paid' as const },
    { reimbursementId: 'RMB-TEST-004', emp: velEmp, usr: velUser, proj: prjWfm, category: 'food' as const, amount: 950, description: 'Late deployment team dinner', status: 'rejected' as const, paymentStatus: 'unpaid' as const },
  ];
  for (const rs of reimbSpecs) {
    if (!(await Reimbursement.exists({ reimbursementId: rs.reimbursementId }))) {
      await Reimbursement.create({
        reimbursementId: rs.reimbursementId,
        employeeId: rs.emp._id,
        userId: rs.usr._id,
        category: rs.category,
        projectId: rs.proj._id,
        expenseDate: addDays(now, -4),
        amount: rs.amount,
        currency: 'INR',
        description: rs.description,
        status: rs.status,
        submittedAt: addDays(now, -3),
        approverUserId: ['approved', 'paid', 'rejected'].includes(rs.status) ? vigneshUser._id : undefined,
        approvedAt: ['approved', 'paid'].includes(rs.status) ? addDays(now, -2) : undefined,
        rejectionReason: rs.status === 'rejected' ? 'Missing itemized GST receipt' : undefined,
        paymentStatus: rs.paymentStatus,
        paidAt: rs.paymentStatus === 'paid' ? addDays(now, -1) : undefined,
        paidByUserId: rs.paymentStatus === 'paid' ? vigneshUser._id : undefined,
        approvalHistory: [{ action: rs.status, comment: TEST_SEED_TAG, actorUserId: rs.usr._id, actorAt: addDays(now, -3) }],
      });
      bump(stats, 'inserted');
    }
  }

  // 13. EOD Reports, Organizational Events, Notifications, Reminders, Audit Logs
  const eodDateKey = toDateKey(addDays(now, -1));
  if (!(await EodReport.exists({ employeeId: dhineshEmp._id, dateKey: eodDateKey }))) {
    await EodReport.create({
      employeeId: dhineshEmp._id,
      userId: dhineshUser._id,
      dateKey: eodDateKey,
      source: 'checkout',
      status: 'delivered',
      workUpdate: {
        workCompleted: 'Completed Portal ticket comments API and HRMS shift form validation.',
        currentProgress: 'Working on shift exception rules UI.',
        pendingWork: 'Cross-browser verification with QA.',
        blockers: 'None',
      },
      submittedAt: addDays(now, -1),
      employeeSnapshot: { name: 'Dhinesh Kumar', employeeCode: 'IV-1201', department: 'Engineering', designation: 'Full-Stack Developer', reportingManager: 'Velmurugan S' },
      attendanceSnapshot: { workingMinutes: 540, checkedOut: true, status: 'present' },
      projectIds: [prjHrms._id, prjPortal._id],
      projectSummaries: [],
      recipients: [{ userId: velUser._id, employeeId: velEmp._id, name: 'Velmurugan S', roles: ['team_leader'], projectIds: [prjHrms._id], inAppStatus: 'sent', emailStatus: 'skipped', deliveredAt: now }],
      attempts: 1,
      generatedAt: addDays(now, -1),
    });
    bump(stats, 'inserted');
  }

  const eventSpecs = [
    { eventId: 'EVT-TEST-001', eventType: 'task_assigned' as const, actorUserId: velUser._id, relatedEmployeeId: dhineshEmp._id, relatedProjectId: prjHrms._id, description: 'Assigned HRMS shift rules UI to Dhinesh Kumar', visibility: 'team' as const },
    { eventId: 'EVT-TEST-002', eventType: 'timesheet_submitted' as const, actorUserId: dhineshUser._id, relatedEmployeeId: dhineshEmp._id, relatedProjectId: prjWfm._id, description: 'Dhinesh Kumar submitted weekly timesheet for review', visibility: 'management' as const },
    { eventId: 'EVT-TEST-003', eventType: 'meeting_created' as const, actorUserId: sathishUser._id, relatedProjectId: prjHrms._id, description: 'Scheduled HRMS Sprint 4 Review & Demo', visibility: 'organization' as const },
  ];
  for (const ev of eventSpecs) {
    if (!(await OrganizationalEvent.exists({ eventId: ev.eventId }))) {
      await OrganizationalEvent.create({ ...ev, occurredAt: now, metadata: { seedTag: TEST_SEED_TAG } });
      bump(stats, 'inserted');
    }
  }

  const notifSpecs = [
    { dedupeKey: 'ws-test-notif-1', recipientUserId: dhineshUser._id, title: 'New Task Assigned', message: 'HRMS: Build Attendance Shift Rules UI', type: 'task_assigned' as const, actionUrl: '/tasks', isRead: false },
    { dedupeKey: 'ws-test-notif-2', recipientUserId: velUser._id, title: 'Timesheet Awaiting Approval', message: 'Dhinesh Kumar submitted a weekly timesheet', type: 'timesheet_reminder' as const, actionUrl: '/timesheets', isRead: false },
    { dedupeKey: 'ws-test-notif-3', recipientUserId: vigneshUser._id, title: 'Critical Ticket Escalation', message: 'TK-TEST-001 exceeded SLA on Customer Portal Development', type: 'ticket_update' as const, actionUrl: '/tickets', isRead: true },
  ];
  for (const ns of notifSpecs) {
    if (!(await Notification.exists({ dedupeKey: ns.dedupeKey }))) {
      await Notification.create(ns);
      bump(stats, 'inserted');
    }
  }

  if (!(await Reminder.exists({ title: 'Review HRMS Sprint 4 Demo Agenda', userId: sathishUser._id }))) {
    await Reminder.create({
      userId: sathishUser._id,
      targetUserId: sathishUser._id,
      title: 'Review HRMS Sprint 4 Demo Agenda',
      message: 'Confirm all test accounts and dashboard metrics before demo',
      remindAt: addDays(now, 1),
      recurrence: 'none',
      entityType: 'meeting',
      actionUrl: '/meetings',
      status: 'pending',
    });
    bump(stats, 'inserted');
  }

  if (!(await AuditLog.exists({ 'metadata.seedTag': TEST_SEED_TAG }))) {
    await AuditLog.create({
      actorUserId: vigneshUser._id,
      action: 'seed.test_data',
      entityType: 'System',
      metadata: { seedTag: TEST_SEED_TAG, employees: 5, projects: 4, clients: 4 },
    });
    bump(stats, 'inserted');
  }

  return stats;
}

const isMainModule =
  process.argv[1] &&
  path.resolve(process.argv[1]).toLowerCase() === path.resolve(__filename).toLowerCase();

if (isMainModule) {
  connectDatabase()
    .then(async () => {
      const stats = await runTestDataSeed();
      console.log('Enterprise test data seed completed:', stats);
    })
    .catch((err) => {
      console.error('Enterprise test data seed failed:', err instanceof Error ? err.message : err);
      process.exitCode = 1;
    })
    .finally(() => disconnectDatabase());
}
