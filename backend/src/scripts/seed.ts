import { connectDatabase, disconnectDatabase } from '../config/database.js';
import {
  ADVANCED_PERMISSION_DEFINITIONS,
  ADVANCED_ROLE_DEFINITIONS,
  ADVANCED_ROLE_GRANTS,
  PERMISSION_LEAVE_TYPE,
  PERMISSIONS,
} from '../config/permissions.js';
import { LeaveType, Permission, Role } from '../models/index.js';

const INITIAL_PERMISSIONS = [
  // Employees
  { key: 'employee.create', module: 'employee', description: 'Create new employees' },
  { key: 'employee.read', module: 'employee', description: 'View employees' },
  { key: 'employee.update', module: 'employee', description: 'Update employee records' },
  { key: 'employee.delete', module: 'employee', description: 'Deactivate or delete employees' },
  // Departments
  { key: 'department.create', module: 'department', description: 'Create departments' },
  { key: 'department.read', module: 'department', description: 'View departments' },
  { key: 'department.update', module: 'department', description: 'Update departments' },
  { key: 'department.delete', module: 'department', description: 'Deactivate departments' },
  // Projects
  { key: 'project.create', module: 'project', description: 'Create projects' },
  { key: 'project.read', module: 'project', description: 'View projects' },
  { key: 'project.update', module: 'project', description: 'Update projects' },
  { key: 'project.delete', module: 'project', description: 'Delete or cancel projects' },
  // Tasks
  { key: 'task.create', module: 'task', description: 'Create tasks' },
  { key: 'task.read', module: 'task', description: 'View tasks' },
  { key: 'task.update', module: 'task', description: 'Update task details or status' },
  { key: 'task.assign', module: 'task', description: 'Assign tasks to employees' },
  { key: 'task.delete', module: 'task', description: 'Delete tasks' },
  // Attendance
  { key: 'attendance.checkin', module: 'attendance', description: 'Check in and check out' },
  { key: 'attendance.read', module: 'attendance', description: 'View attendance records' },
  { key: 'attendance.manage', module: 'attendance', description: 'Manage all employee attendance' },
  // Leave
  { key: 'leave.apply', module: 'leave', description: 'Submit leave requests' },
  { key: 'leave.read', module: 'leave', description: 'View leave requests' },
  { key: 'leave.approve', module: 'leave', description: 'Approve or reject leave requests' },
  // Reports & Audit & Roles
  { key: 'reports.read', module: 'reports', description: 'View analytics and export reports' },
  { key: 'audit.read', module: 'audit', description: 'View audit logs' },
  { key: 'roles.manage', module: 'roles', description: 'Manage roles and permissions' },
  { key: 'users.manage', module: 'users', description: 'Manage user accounts and role assignments' },
  { key: 'settings.manage', module: 'settings', description: 'Manage system settings' },
  // Advanced features (leave balances, task transitions, chat, EOD, reminders)
  ...ADVANCED_PERMISSION_DEFINITIONS,
];

const ROLE_DEFINITIONS = [
  {
    name: 'Super Admin',
    slug: 'super_admin',
    description: 'Complete application access across all modules and system settings',
    isSystem: true,
    // eod.receive_all designates EOD recipients (Director/MD), not an access right.
    permissionKeys: INITIAL_PERMISSIONS.map((p) => p.key).filter(
      (k) => k !== PERMISSIONS.EOD_RECEIVE_ALL
    ),
    menuKeys: [
      'dashboard',
      'employees',
      'departments',
      'projects',
      'tasks',
      'attendance',
      'leave',
      'analytics',
      'roles',
      'audit',
    ],
  },
  {
    name: 'Admin / HR Manager',
    slug: 'hr_manager',
    description: 'Manage employees, departments, attendance, leave requests, and HR analytics',
    isSystem: true,
    permissionKeys: [
      'employee.create',
      'employee.read',
      'employee.update',
      'employee.delete',
      'department.create',
      'department.read',
      'department.update',
      'department.delete',
      'attendance.checkin',
      'attendance.read',
      'attendance.manage',
      'leave.apply',
      'leave.read',
      'leave.approve',
      'reports.read',
    ],
    menuKeys: [
      'dashboard',
      'employees',
      'departments',
      'attendance',
      'leave',
      'analytics',
    ],
  },
  {
    name: 'Project Manager',
    slug: 'project_manager',
    description: 'Manage assigned projects, tasks, team members, and team leave reviews',
    isSystem: true,
    permissionKeys: [
      'employee.read',
      'department.read',
      'project.create',
      'project.read',
      'project.update',
      'task.create',
      'task.read',
      'task.update',
      'task.assign',
      'attendance.checkin',
      'attendance.read',
      'leave.apply',
      'leave.read',
      'leave.approve',
      'reports.read',
    ],
    menuKeys: [
      'dashboard',
      'projects',
      'tasks',
      'attendance',
      'leave',
      'analytics',
    ],
  },
  {
    name: 'Employee',
    slug: 'employee',
    description: 'Standard employee access for tasks, projects, attendance, and leave',
    isSystem: true,
    permissionKeys: [
      'project.read',
      'task.read',
      'task.update',
      'attendance.checkin',
      'attendance.read',
      'leave.apply',
      'leave.read',
    ],
    menuKeys: ['dashboard', 'projects', 'tasks', 'attendance', 'leave'],
  },
];

// Merge advanced grants into the base role definitions.
for (const role of ROLE_DEFINITIONS) {
  const grant = ADVANCED_ROLE_GRANTS[role.slug];
  if (!grant) continue;
  role.permissionKeys = Array.from(new Set([...role.permissionKeys, ...grant.permissions]));
  role.menuKeys = Array.from(new Set([...role.menuKeys, ...grant.menuKeys]));
}
ROLE_DEFINITIONS.push(...ADVANCED_ROLE_DEFINITIONS);

const INITIAL_LEAVE_TYPES = [
  {
    name: 'Annual Leave',
    code: 'ANNUAL',
    description: 'Paid annual vacation leave',
    defaultDaysPerYear: 18,
    isPaid: true,
    carryForwardLimit: 5,
  },
  {
    name: 'Sick Leave',
    code: 'SICK',
    description: 'Paid medical and sick leave',
    defaultDaysPerYear: 10,
    isPaid: true,
    carryForwardLimit: 0,
  },
  {
    name: 'Casual Leave',
    code: 'CASUAL',
    description: 'Paid short-notice personal leave',
    defaultDaysPerYear: 6,
    isPaid: true,
    carryForwardLimit: 0,
  },
  PERMISSION_LEAVE_TYPE,
];

const seed = async () => {
  await connectDatabase();

  // 1. Upsert permissions
  await Permission.bulkWrite(
    INITIAL_PERMISSIONS.map((perm) => ({
      updateOne: {
        filter: { key: perm.key },
        update: { $set: perm },
        upsert: true,
      },
    }))
  );

  const allPermissions = await Permission.find({}).lean();
  const permIdByKey = new Map(allPermissions.map((p) => [p.key, p._id]));

  // 2. Upsert roles
  for (const roleDef of ROLE_DEFINITIONS) {
    const permissionIds = roleDef.permissionKeys
      .map((key) => permIdByKey.get(key))
      .filter((id): id is NonNullable<typeof id> => Boolean(id));

    await Role.findOneAndUpdate(
      { slug: roleDef.slug },
      {
        $set: {
          name: roleDef.name,
          slug: roleDef.slug,
          description: roleDef.description,
          permissions: permissionIds,
          menuKeys: roleDef.menuKeys,
          isSystem: roleDef.isSystem,
          isActive: true,
        },
      },
      { upsert: true, returnDocument: 'after' }
    );
  }

  // 3. Upsert leave types
  await LeaveType.bulkWrite(
    INITIAL_LEAVE_TYPES.map((lt) => ({
      updateOne: {
        filter: { code: lt.code },
        update: { $set: lt },
        upsert: true,
      },
    }))
  );

  console.log(
    `[Seed] Synced ${INITIAL_PERMISSIONS.length} permissions, ${ROLE_DEFINITIONS.length} roles, and ${INITIAL_LEAVE_TYPES.length} leave types.`
  );
  await disconnectDatabase();
};

seed().catch(async (error) => {
  console.error('[Seed] Failed:', error);
  await disconnectDatabase();
  process.exit(1);
});
