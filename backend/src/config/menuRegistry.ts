export type MenuPortal = 'internal' | 'client';

export interface MenuCategoryDef {
  id: string;
  label: string;
  order: number;
  icon: string;
  portal?: MenuPortal;
}

export interface MenuItemDef {
  id: string;
  label: string;
  groupId: string;
  route: string;
  icon: string;
  order: number;
  active: boolean;
  permission?: string;
  anyPermissions?: string[];
  parentId?: string;
  portal?: MenuPortal;
}

export const MENU_CATEGORIES: MenuCategoryDef[] = [
  { id: 'overview', label: 'Overview', order: 1, icon: 'dashboard', portal: 'internal' },
  { id: 'organization', label: 'Organization Management', order: 2, icon: 'organization', portal: 'internal' },
  { id: 'project_task', label: 'Project & Work Management', order: 3, icon: 'projects', portal: 'internal' },
  { id: 'hr_attendance', label: 'HR & Attendance Management', order: 4, icon: 'hr', portal: 'internal' },
  { id: 'communication', label: 'Communication & Collaboration', order: 5, icon: 'chat', portal: 'internal' },
  { id: 'documents_finance', label: 'Documents & Finance', order: 6, icon: 'documents', portal: 'internal' },
  { id: 'reports_analytics', label: 'Reports & Analytics', order: 7, icon: 'analytics', portal: 'internal' },
  { id: 'admin_security', label: 'Administration & Security', order: 8, icon: 'security', portal: 'internal' },
];

export const MENU_ITEMS: MenuItemDef[] = [
  {
    id: 'dashboard_management',
    label: 'Management Dashboard',
    groupId: 'overview',
    route: '/dashboard/management',
    icon: 'dashboard',
    order: 1,
    active: true,
    permission: 'dashboard.management.view',
  },
  {
    id: 'dashboard_hr',
    label: 'HR Dashboard',
    groupId: 'overview',
    route: '/dashboard/hr',
    icon: 'dashboard',
    order: 2,
    active: true,
    permission: 'dashboard.hr.view',
  },
  {
    id: 'dashboard_project_manager',
    label: 'Project Manager Dashboard',
    groupId: 'overview',
    route: '/dashboard/project-manager',
    icon: 'dashboard',
    order: 3,
    active: true,
    permission: 'dashboard.project_manager.view',
  },
  {
    id: 'dashboard_team_leader',
    label: 'Team Leader Dashboard',
    groupId: 'overview',
    route: '/dashboard/team-leader',
    icon: 'dashboard',
    order: 4,
    active: true,
    permission: 'dashboard.team_leader.view',
  },
  {
    id: 'dashboard_employee',
    label: 'Employee Dashboard',
    groupId: 'overview',
    route: '/dashboard/employee',
    icon: 'dashboard',
    order: 5,
    active: true,
    permission: 'dashboard.employee.view',
  },
  {
    id: 'employees',
    label: 'Employees',
    groupId: 'organization',
    route: '/employees',
    icon: 'employees',
    order: 1,
    active: true,
    permission: 'employee.read',
  },
  {
    id: 'departments',
    label: 'Departments',
    groupId: 'organization',
    route: '/departments',
    icon: 'departments',
    order: 2,
    active: true,
    permission: 'department.read',
  },
  {
    id: 'clients',
    label: 'Client Master',
    groupId: 'organization',
    route: '/clients',
    icon: 'clients',
    order: 3,
    active: true,
    permission: 'client.read',
  },
  {
    id: 'client_portal',
    label: 'Client Portal',
    groupId: 'organization',
    route: '/client-portal',
    icon: 'client_portal',
    order: 4,
    active: true,
    permission: 'client_portal.view',
  },
  {
    id: 'projects',
    label: 'Project Master',
    groupId: 'project_task',
    route: '/projects',
    icon: 'projects',
    order: 1,
    active: true,
    permission: 'project.read',
  },
  {
    id: 'project_assignments',
    label: 'Project Assignments',
    groupId: 'project_task',
    route: '/project-assignments',
    icon: 'project_assignments',
    order: 2,
    active: true,
    permission: 'project.assignment.read',
  },
  {
    id: 'tasks',
    label: 'Tasks',
    groupId: 'project_task',
    route: '/tasks',
    icon: 'tasks',
    order: 3,
    active: true,
    permission: 'task.read',
  },
  {
    id: 'tickets',
    label: 'Ticketing System',
    groupId: 'project_task',
    route: '/tickets',
    icon: 'tickets',
    order: 4,
    active: true,
    permission: 'ticket.read',
  },
  {
    id: 'time_tracking',
    label: 'Time Tracking',
    groupId: 'project_task',
    route: '/time-tracking',
    icon: 'time_tracking',
    order: 5,
    active: true,
    permission: 'time_entry.read',
  },
  {
    id: 'timesheets',
    label: 'Timesheets',
    groupId: 'project_task',
    route: '/timesheets',
    icon: 'timesheets',
    order: 6,
    active: true,
    permission: 'timesheet.read',
  },
  {
    id: 'attendance',
    label: 'Attendance & Leave',
    groupId: 'hr_attendance',
    route: '/attendance',
    icon: 'attendance',
    order: 1,
    active: true,
    permission: 'attendance.read',
  },
  {
    id: 'attendance_master',
    label: 'Attendance Master',
    groupId: 'hr_attendance',
    route: '/attendance-master',
    icon: 'attendance_master',
    order: 2,
    active: true,
    permission: 'attendance.master.read',
  },
  {
    id: 'holidays',
    label: 'Holiday Calendar',
    groupId: 'hr_attendance',
    route: '/holidays',
    icon: 'holidays',
    order: 3,
    active: true,
    anyPermissions: ['attendance.read', 'holiday.manage', 'hr.config.read'],
  },
  {
    id: 'celebrations',
    label: 'Work Anniversaries & Birthdays',
    groupId: 'hr_attendance',
    route: '/celebrations',
    icon: 'celebrations',
    order: 4,
    active: true,
    permission: 'hr.celebrations.read',
  },
  {
    id: 'hr_config',
    label: 'HR & Attendance Configuration',
    groupId: 'hr_attendance',
    route: '/hr-config',
    icon: 'hr_config',
    order: 5,
    active: true,
    anyPermissions: [
      'hr.config.read',
      'hr.config.manage',
      'leave.policy.manage',
      'holiday.manage',
      'attendance.policy.manage',
    ],
  },
  {
    id: 'chat',
    label: 'Team Chat',
    groupId: 'communication',
    route: '/chat',
    icon: 'chat',
    order: 1,
    active: true,
    anyPermissions: ['chat.project', 'chat.task'],
  },
  {
    id: 'meetings',
    label: 'Meetings',
    groupId: 'communication',
    route: '/meetings',
    icon: 'meetings',
    order: 2,
    active: true,
    permission: 'meeting.read',
  },
  {
    id: 'events_recorder',
    label: 'Events Recorder',
    groupId: 'communication',
    route: '/events-recorder',
    icon: 'events_recorder',
    order: 3,
    active: true,
    permission: 'events.read',
  },
  {
    id: 'notifications',
    label: 'Notifications & Reminders',
    groupId: 'communication',
    route: '/notifications',
    icon: 'notifications',
    order: 4,
    active: true,
  },
  {
    id: 'project_repository',
    label: 'Project Repository',
    groupId: 'documents_finance',
    route: '/project-repository',
    icon: 'project_repository',
    order: 1,
    active: true,
    permission: 'document.read',
  },
  {
    id: 'reimbursements',
    label: 'Reimbursements',
    groupId: 'documents_finance',
    route: '/reimbursements',
    icon: 'reimbursements',
    order: 2,
    active: true,
    permission: 'reimbursement.read',
  },
  {
    id: 'eod',
    label: 'EOD Reports',
    groupId: 'reports_analytics',
    route: '/eod-reports',
    icon: 'eod',
    order: 1,
    active: true,
    anyPermissions: ['eod.read', 'eod.read.team', 'eod.read.all'],
  },
  {
    id: 'analytics',
    label: 'Analytics',
    groupId: 'reports_analytics',
    route: '/analytics',
    icon: 'analytics',
    order: 2,
    active: true,
    permission: 'reports.read',
  },
  {
    id: 'roles',
    label: 'Roles & Permissions',
    groupId: 'admin_security',
    route: '/roles',
    icon: 'roles',
    order: 1,
    active: true,
    permission: 'roles.manage',
  },
  {
    id: 'audit',
    label: 'Audit Logs',
    groupId: 'admin_security',
    route: '/audit-logs',
    icon: 'audit',
    order: 2,
    active: true,
    permission: 'audit.read',
  },
];

/** Legacy menu keys retained for backward compatibility with existing Role documents. */
export const LEGACY_MENU_KEYS = new Set<string>(['leave', 'dashboard']);

export const isKnownMenuKey = (key: string): boolean =>
  MENU_ITEMS.some((item) => item.id === key) || LEGACY_MENU_KEYS.has(key);

export const validateMenuRegistry = () => {
  const categoryIds = new Set(MENU_CATEGORIES.map((c) => c.id));
  const itemIds = new Set(MENU_ITEMS.map((i) => i.id));
  const seenIds = new Set<string>();
  const seenRoutes = new Set<string>();
  for (const item of MENU_ITEMS) {
    if (!item.id || !item.label) {
      throw new Error(`Menu item missing required id or label: ${JSON.stringify(item)}`);
    }
    if (!item.route.startsWith('/')) {
      throw new Error(`Menu item "${item.id}" route must start with "/": ${item.route}`);
    }
    if (item.order <= 0) {
      throw new Error(`Menu item "${item.id}" order must be positive`);
    }
    if (seenIds.has(item.id)) {
      throw new Error(`Duplicate menu id in registry: ${item.id}`);
    }
    seenIds.add(item.id);
    if (seenRoutes.has(item.route)) {
      throw new Error(`Duplicate menu route in registry: ${item.route}`);
    }
    seenRoutes.add(item.route);
    if (!categoryIds.has(item.groupId)) {
      throw new Error(`Menu item "${item.id}" references unknown groupId "${item.groupId}"`);
    }
    if (item.parentId) {
      if (item.parentId === item.id) {
        throw new Error(`Menu item "${item.id}" cannot reference itself as parentId`);
      }
      if (!itemIds.has(item.parentId)) {
        throw new Error(`Menu item "${item.id}" references unknown parentId "${item.parentId}"`);
      }
    }
    if (item.portal && item.portal !== 'internal' && item.portal !== 'client') {
      throw new Error(`Menu item "${item.id}" has invalid portal "${item.portal}"`);
    }
  }
  return true;
};

validateMenuRegistry();
