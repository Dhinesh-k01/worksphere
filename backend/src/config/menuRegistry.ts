export interface MenuCategoryDef {
  id: string;
  label: string;
  order: number;
  icon: string;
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
}

export const MENU_CATEGORIES: MenuCategoryDef[] = [
  { id: 'overview', label: 'Overview', order: 1, icon: 'dashboard' },
  { id: 'organization', label: 'Organization Management', order: 2, icon: 'organization' },
  { id: 'project_task', label: 'Project & Task Management', order: 3, icon: 'projects' },
  { id: 'hr_attendance', label: 'HR & Attendance Management', order: 4, icon: 'hr' },
  { id: 'communication', label: 'Communication', order: 5, icon: 'chat' },
  { id: 'reports_analytics', label: 'Reports & Analytics', order: 6, icon: 'analytics' },
  { id: 'admin_security', label: 'Administration & Security', order: 7, icon: 'security' },
];

export const MENU_ITEMS: MenuItemDef[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    groupId: 'overview',
    route: '/',
    icon: 'dashboard',
    order: 1,
    active: true,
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
    id: 'projects',
    label: 'Projects',
    groupId: 'project_task',
    route: '/projects',
    icon: 'projects',
    order: 1,
    active: true,
    permission: 'project.read',
  },
  {
    id: 'tasks',
    label: 'Tasks',
    groupId: 'project_task',
    route: '/tasks',
    icon: 'tasks',
    order: 2,
    active: true,
    permission: 'task.read',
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
    id: 'hr_config',
    label: 'HR & Attendance Configuration',
    groupId: 'hr_attendance',
    route: '/hr-config',
    icon: 'hr_config',
    order: 3,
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

export const validateMenuRegistry = () => {
  const categoryIds = new Set(MENU_CATEGORIES.map((c) => c.id));
  const seenIds = new Set<string>();
  const seenRoutes = new Set<string>();
  for (const item of MENU_ITEMS) {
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
  }
  return true;
};

validateMenuRegistry();
