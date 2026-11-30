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
    menuKeys: ['chat', 'eod'],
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
];
const LEADERSHIP_MENUS = ['dashboard', 'employees', 'projects', 'tasks', 'attendance', 'leave', 'analytics', 'chat', 'eod'];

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
