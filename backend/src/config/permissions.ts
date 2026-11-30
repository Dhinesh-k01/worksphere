/**
 * Permission keys introduced by the advanced feature set. Keeping them in one
 * place avoids typos between routes, services, seed and migration scripts.
 */
export const PERMISSIONS = {
  // Leave balances
  LEAVE_BALANCE_READ: 'leave.balance.read',
  LEAVE_BALANCE_MANAGE: 'leave.balance.manage',
  LEAVE_APPROVE: 'leave.approve',
  // Projects & tasks
  PROJECT_VIEW_ALL: 'project.view_all',
  TASK_STATUS_UPDATE: 'task.status.update',
  TASK_STATUS_COMPLETE: 'task.status.complete',
  TASK_STATUS_MANAGE: 'task.status.manage',
  TASK_HISTORY_READ: 'task.history.read',
  // Chat
  CHAT_PROJECT: 'chat.project',
  CHAT_TASK: 'chat.task',
  // EOD
  EOD_READ: 'eod.read',
  EOD_READ_TEAM: 'eod.read.team',
  EOD_READ_ALL: 'eod.read.all',
  EOD_RECEIVE_ALL: 'eod.receive_all',
  EOD_MANAGE: 'eod.manage',
  // Attendance reminders
  ATTENDANCE_REMINDER_CONFIGURE: 'attendance.reminder.configure',
  // HR & Attendance Configuration + Attendance Master
  HR_CONFIG_READ: 'hr.config.read',
  HR_CONFIG_MANAGE: 'hr.config.manage',
  LEAVE_POLICY_MANAGE: 'leave.policy.manage',
  LEAVE_ACCRUAL_MANAGE: 'leave.accrual.manage',
  HOLIDAY_MANAGE: 'holiday.manage',
  ATTENDANCE_POLICY_MANAGE: 'attendance.policy.manage',
  ATTENDANCE_MASTER_READ: 'attendance.master.read',
  ATTENDANCE_MASTER_EXPORT: 'attendance.master.export',
} as const;

export const ADVANCED_PERMISSION_DEFINITIONS = [
  { key: PERMISSIONS.LEAVE_BALANCE_READ, module: 'leave', description: "View any employee's leave balance and history" },
  { key: PERMISSIONS.LEAVE_BALANCE_MANAGE, module: 'leave', description: 'Adjust employee leave allocations and carry-forward' },
  { key: PERMISSIONS.PROJECT_VIEW_ALL, module: 'project', description: 'View all projects and tasks regardless of membership' },
  { key: PERMISSIONS.TASK_STATUS_UPDATE, module: 'task', description: 'Move tasks you are involved in between statuses' },
  { key: PERMISSIONS.TASK_STATUS_COMPLETE, module: 'task', description: 'Move tasks into the Completed status' },
  { key: PERMISSIONS.TASK_STATUS_MANAGE, module: 'task', description: 'Move any accessible task between statuses' },
  { key: PERMISSIONS.TASK_HISTORY_READ, module: 'task', description: 'View task status change history' },
  { key: PERMISSIONS.CHAT_PROJECT, module: 'chat', description: 'Participate in project chat' },
  { key: PERMISSIONS.CHAT_TASK, module: 'chat', description: 'Participate in task discussions' },
  { key: PERMISSIONS.EOD_READ, module: 'eod', description: 'View your own EOD reports' },
  { key: PERMISSIONS.EOD_READ_TEAM, module: 'eod', description: 'View EOD reports of employees and projects you manage' },
  { key: PERMISSIONS.EOD_READ_ALL, module: 'eod', description: 'View all EOD reports' },
  { key: PERMISSIONS.EOD_RECEIVE_ALL, module: 'eod', description: 'Receive organization-wide EOD reports (Director / MD)' },
  { key: PERMISSIONS.EOD_MANAGE, module: 'eod', description: 'Retry failed EOD report deliveries' },
  { key: PERMISSIONS.ATTENDANCE_REMINDER_CONFIGURE, module: 'attendance', description: 'Configure checkout reminder and EOD automation settings' },
  { key: PERMISSIONS.HR_CONFIG_READ, module: 'hr_config', description: 'View HR and attendance configuration' },
  { key: PERMISSIONS.HR_CONFIG_MANAGE, module: 'hr_config', description: 'Manage company-wide HR configuration and leave year' },
  { key: PERMISSIONS.LEAVE_POLICY_MANAGE, module: 'leave', description: 'Create and edit company leave types and policies' },
  { key: PERMISSIONS.LEAVE_ACCRUAL_MANAGE, module: 'leave', description: 'Configure and run monthly leave accrual allocations' },
  { key: PERMISSIONS.HOLIDAY_MANAGE, module: 'hr_config', description: 'Manage company yearly holiday calendar' },
  { key: PERMISSIONS.ATTENDANCE_POLICY_MANAGE, module: 'attendance', description: 'Configure attendance rules, working days and weekly offs' },
  { key: PERMISSIONS.ATTENDANCE_MASTER_READ, module: 'attendance', description: 'View monthly Attendance Master and daily summaries' },
  { key: PERMISSIONS.ATTENDANCE_MASTER_EXPORT, module: 'attendance', description: 'Export monthly Attendance Master reports' },
];

const P = PERMISSIONS;

/**
 * New permissions granted to the existing system roles. Applied with $addToSet
 * by the migration so custom permission edits on those roles are preserved.
 * eod.receive_all is deliberately NOT given to super_admin: it designates EOD
 * recipients (Director / MD), it is not an access right.
 */
export const ADVANCED_ROLE_GRANTS: Record<string, { permissions: string[]; menuKeys: string[] }> = {
  super_admin: {
    permissions: Object.values(P).filter((k) => k !== P.EOD_RECEIVE_ALL),
    menuKeys: ['chat', 'eod', 'hr_config', 'attendance_master'],
  },
  hr_manager: {
    permissions: [
      P.LEAVE_BALANCE_READ,
      P.LEAVE_BALANCE_MANAGE,
      P.EOD_READ,
      P.EOD_READ_TEAM,
      P.EOD_READ_ALL,
      P.EOD_MANAGE,
      P.ATTENDANCE_REMINDER_CONFIGURE,
    ],
    menuKeys: ['eod'],
  },
  project_manager: {
    permissions: [
      P.LEAVE_BALANCE_READ,
      P.TASK_STATUS_UPDATE,
      P.TASK_STATUS_COMPLETE,
      P.TASK_HISTORY_READ,
      P.CHAT_PROJECT,
      P.CHAT_TASK,
      P.EOD_READ,
      P.EOD_READ_TEAM,
    ],
    menuKeys: ['chat', 'eod'],
  },
  employee: {
    permissions: [P.TASK_STATUS_UPDATE, P.TASK_HISTORY_READ, P.CHAT_PROJECT, P.CHAT_TASK, P.EOD_READ],
    menuKeys: ['chat', 'eod'],
  },
};

const LEADERSHIP_PERMISSIONS = [
  'employee.read',
  'department.read',
  'project.read',
  'task.read',
  'attendance.checkin',
  'attendance.read',
  'leave.apply',
  'leave.read',
  'reports.read',
  P.PROJECT_VIEW_ALL,
  P.TASK_HISTORY_READ,
  P.LEAVE_BALANCE_READ,
  P.CHAT_PROJECT,
  P.CHAT_TASK,
  P.EOD_READ,
  P.EOD_READ_TEAM,
  P.EOD_READ_ALL,
  P.EOD_RECEIVE_ALL,
  P.HR_CONFIG_READ,
  P.HR_CONFIG_MANAGE,
  P.LEAVE_POLICY_MANAGE,
  P.LEAVE_ACCRUAL_MANAGE,
  P.HOLIDAY_MANAGE,
  P.ATTENDANCE_POLICY_MANAGE,
  P.ATTENDANCE_MASTER_READ,
  P.ATTENDANCE_MASTER_EXPORT,
];
const LEADERSHIP_MENUS = ['dashboard', 'employees', 'projects', 'tasks', 'attendance', 'attendance_master', 'leave', 'analytics', 'chat', 'eod', 'hr_config'];

/** New roles; created only when missing, never overwritten. */
export const ADVANCED_ROLE_DEFINITIONS = [
  {
    name: 'Team Leader',
    slug: 'team_leader',
    description: 'Leads a project team: assigns tasks, verifies completion and receives team EOD reports',
    isSystem: true,
    permissionKeys: [
      'employee.read',
      'project.read',
      'task.create',
      'task.read',
      'task.update',
      'task.assign',
      'attendance.checkin',
      'attendance.read',
      'leave.apply',
      'leave.read',
      P.TASK_STATUS_UPDATE,
      P.TASK_STATUS_COMPLETE,
      P.TASK_HISTORY_READ,
      P.CHAT_PROJECT,
      P.CHAT_TASK,
      P.EOD_READ,
      P.EOD_READ_TEAM,
    ],
    menuKeys: ['dashboard', 'projects', 'tasks', 'attendance', 'leave', 'chat', 'eod'],
  },
  {
    name: 'Director',
    slug: 'director',
    description: 'Organization leadership: views all projects and receives every EOD report',
    isSystem: true,
    permissionKeys: LEADERSHIP_PERMISSIONS,
    menuKeys: LEADERSHIP_MENUS,
  },
  {
    name: 'Managing Director',
    slug: 'managing_director',
    description: 'Executive leadership: views all projects and receives every EOD report',
    isSystem: true,
    permissionKeys: LEADERSHIP_PERMISSIONS,
    menuKeys: LEADERSHIP_MENUS,
  },
  {
    name: 'Digital Marketing',
    slug: 'digital_marketing',
    description: 'Digital Marketing team: manages campaign projects/tasks, attendance, leave, chat and EOD reports',
    isSystem: false,
    permissionKeys: [
      'employee.read',
      'project.read',
      'task.create',
      'task.read',
      'task.update',
      'task.assign',
      'attendance.checkin',
      'attendance.read',
      'leave.apply',
      'leave.read',
      P.TASK_STATUS_UPDATE,
      P.TASK_HISTORY_READ,
      P.CHAT_PROJECT,
      P.CHAT_TASK,
      P.EOD_READ,
    ],
    menuKeys: ['dashboard', 'projects', 'tasks', 'attendance', 'leave', 'chat', 'eod'],
  },
];

/** Hourly Permission leave type (12 hours / year by default, adjustable by HR). */
export const PERMISSION_LEAVE_TYPE = {
  name: 'Permission',
  code: 'PERMISSION',
  description: 'Short hourly permission (counted in hours, not full days)',
  defaultDaysPerYear: 12,
  unit: 'hours' as const,
  isPaid: true,
  carryForwardLimit: 0,
  allowNegativeBalance: false,
};
