import { ReactNode } from 'react';
import AdminPanelSettingsOutlinedIcon from '@mui/icons-material/AdminPanelSettingsOutlined';
import ApartmentOutlinedIcon from '@mui/icons-material/ApartmentOutlined';
import AssessmentOutlinedIcon from '@mui/icons-material/AssessmentOutlined';
import DashboardOutlinedIcon from '@mui/icons-material/DashboardOutlined';
import EventAvailableOutlinedIcon from '@mui/icons-material/EventAvailableOutlined';
import EventNoteOutlinedIcon from '@mui/icons-material/EventNoteOutlined';
import FolderOutlinedIcon from '@mui/icons-material/FolderOutlined';
import ForumOutlinedIcon from '@mui/icons-material/ForumOutlined';
import HistoryOutlinedIcon from '@mui/icons-material/HistoryOutlined';
import PeopleOutlineIcon from '@mui/icons-material/PeopleOutline';
import SecurityOutlinedIcon from '@mui/icons-material/SecurityOutlined';
import SummarizeOutlinedIcon from '@mui/icons-material/SummarizeOutlined';
import TaskAltOutlinedIcon from '@mui/icons-material/TaskAltOutlined';
import TuneOutlinedIcon from '@mui/icons-material/TuneOutlined';
import WorkOutlineIcon from '@mui/icons-material/WorkOutline';
import GroupsOutlinedIcon from '@mui/icons-material/GroupsOutlined';

export interface MenuCategoryConfig {
  id: string;
  label: string;
  order: number;
  iconKey: string;
}

export interface MenuItemConfig {
  /** Must match Role.menuKeys stored in MongoDB. */
  id: string;
  label: string;
  groupId: string;
  route: string;
  iconKey: string;
  order: number;
  active: boolean;
  permission?: string;
  anyPermissions?: string[];
  /** Optional route prefixes that should also highlight this menu item. */
  activeMatchPrefixes?: string[];
}

export const MENU_CATEGORIES: MenuCategoryConfig[] = [
  { id: 'overview', label: 'Overview', order: 1, iconKey: 'dashboard' },
  { id: 'organization', label: 'Organization Management', order: 2, iconKey: 'organization' },
  { id: 'project_task', label: 'Project & Task Management', order: 3, iconKey: 'projects' },
  { id: 'hr_attendance', label: 'HR & Attendance Management', order: 4, iconKey: 'hr' },
  { id: 'communication', label: 'Communication', order: 5, iconKey: 'chat' },
  { id: 'reports_analytics', label: 'Reports & Analytics', order: 6, iconKey: 'analytics' },
  { id: 'admin_security', label: 'Administration & Security', order: 7, iconKey: 'security' },
];

export const MENU_ITEMS: MenuItemConfig[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    groupId: 'overview',
    route: '/',
    iconKey: 'dashboard',
    order: 1,
    active: true,
  },
  {
    id: 'employees',
    label: 'Employees',
    groupId: 'organization',
    route: '/employees',
    iconKey: 'employees',
    order: 1,
    active: true,
    permission: 'employee.read',
  },
  {
    id: 'departments',
    label: 'Departments',
    groupId: 'organization',
    route: '/departments',
    iconKey: 'departments',
    order: 2,
    active: true,
    permission: 'department.read',
  },
  {
    id: 'projects',
    label: 'Projects',
    groupId: 'project_task',
    route: '/projects',
    iconKey: 'projects',
    order: 1,
    active: true,
    permission: 'project.read',
  },
  {
    id: 'tasks',
    label: 'Tasks',
    groupId: 'project_task',
    route: '/tasks',
    iconKey: 'tasks',
    order: 2,
    active: true,
    permission: 'task.read',
    activeMatchPrefixes: ['/tasks/'],
  },
  {
    id: 'attendance',
    label: 'Attendance & Leave',
    groupId: 'hr_attendance',
    route: '/attendance',
    iconKey: 'attendance',
    order: 1,
    active: true,
    permission: 'attendance.read',
  },
  {
    id: 'attendance_master',
    label: 'Attendance Master',
    groupId: 'hr_attendance',
    route: '/attendance-master',
    iconKey: 'attendance_master',
    order: 2,
    active: true,
    permission: 'attendance.master.read',
  },
  {
    id: 'hr_config',
    label: 'HR & Attendance Configuration',
    groupId: 'hr_attendance',
    route: '/hr-config',
    iconKey: 'hr_config',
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
    iconKey: 'chat',
    order: 1,
    active: true,
    anyPermissions: ['chat.project', 'chat.task'],
  },
  {
    id: 'eod',
    label: 'EOD Reports',
    groupId: 'reports_analytics',
    route: '/eod-reports',
    iconKey: 'eod',
    order: 1,
    active: true,
    anyPermissions: ['eod.read', 'eod.read.team', 'eod.read.all'],
  },
  {
    id: 'analytics',
    label: 'Analytics',
    groupId: 'reports_analytics',
    route: '/analytics',
    iconKey: 'analytics',
    order: 2,
    active: true,
    permission: 'reports.read',
  },
  {
    id: 'roles',
    label: 'Roles & Permissions',
    groupId: 'admin_security',
    route: '/roles',
    iconKey: 'roles',
    order: 1,
    active: true,
    permission: 'roles.manage',
  },
  {
    id: 'audit',
    label: 'Audit Logs',
    groupId: 'admin_security',
    route: '/audit-logs',
    iconKey: 'audit',
    order: 2,
    active: true,
    permission: 'audit.read',
  },
];

export const getMenuIcon = (iconKey: string): ReactNode => {
  switch (iconKey) {
    case 'dashboard':
      return <DashboardOutlinedIcon fontSize="small" />;
    case 'organization':
      return <GroupsOutlinedIcon fontSize="small" />;
    case 'employees':
      return <PeopleOutlineIcon fontSize="small" />;
    case 'departments':
      return <ApartmentOutlinedIcon fontSize="small" />;
    case 'projects':
      return <FolderOutlinedIcon fontSize="small" />;
    case 'tasks':
      return <TaskAltOutlinedIcon fontSize="small" />;
    case 'hr':
      return <WorkOutlineIcon fontSize="small" />;
    case 'attendance':
      return <EventAvailableOutlinedIcon fontSize="small" />;
    case 'attendance_master':
      return <EventNoteOutlinedIcon fontSize="small" />;
    case 'hr_config':
      return <TuneOutlinedIcon fontSize="small" />;
    case 'chat':
      return <ForumOutlinedIcon fontSize="small" />;
    case 'eod':
      return <SummarizeOutlinedIcon fontSize="small" />;
    case 'analytics':
      return <AssessmentOutlinedIcon fontSize="small" />;
    case 'security':
      return <SecurityOutlinedIcon fontSize="small" />;
    case 'roles':
      return <AdminPanelSettingsOutlinedIcon fontSize="small" />;
    case 'audit':
      return <HistoryOutlinedIcon fontSize="small" />;
    default:
      return <DashboardOutlinedIcon fontSize="small" />;
  }
};

export const getActiveMenuItems = (): MenuItemConfig[] =>
  MENU_ITEMS.filter((item) => item.active);

export const getCategorizedMenus = (
  categories: MenuCategoryConfig[] = MENU_CATEGORIES,
  items: MenuItemConfig[] = getActiveMenuItems()
): Array<{ category: MenuCategoryConfig; items: MenuItemConfig[] }> => {
  const sortedCategories = [...categories].sort((a, b) => a.order - b.order);
  return sortedCategories
    .map((category) => ({
      category,
      items: items
        .filter((item) => item.groupId === category.id)
        .sort((a, b) => a.order - b.order),
    }))
    .filter((group) => group.items.length > 0);
};

export const isMenuRouteActive = (item: MenuItemConfig, pathname: string): boolean => {
  if (pathname === item.route) return true;
  return Boolean(item.activeMatchPrefixes?.some((prefix) => pathname.startsWith(prefix)));
};

if (import.meta.env.DEV) {
  const catIds = new Set(MENU_CATEGORIES.map((c) => c.id));
  const ids = new Set<string>();
  const routes = new Set<string>();
  for (const item of MENU_ITEMS) {
    if (ids.has(item.id)) throw new Error(`Duplicate menu id: ${item.id}`);
    ids.add(item.id);
    if (routes.has(item.route)) throw new Error(`Duplicate menu route: ${item.route}`);
    routes.add(item.route);
    if (!catIds.has(item.groupId)) throw new Error(`Invalid groupId "${item.groupId}" on menu "${item.id}"`);
  }
}
