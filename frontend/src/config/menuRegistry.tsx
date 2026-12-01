import { ReactNode } from 'react';
import AdminPanelSettingsOutlinedIcon from '@mui/icons-material/AdminPanelSettingsOutlined';
import ApartmentOutlinedIcon from '@mui/icons-material/ApartmentOutlined';
import AssessmentOutlinedIcon from '@mui/icons-material/AssessmentOutlined';
import AssignmentIndOutlinedIcon from '@mui/icons-material/AssignmentIndOutlined';
import BusinessOutlinedIcon from '@mui/icons-material/BusinessOutlined';
import CakeOutlinedIcon from '@mui/icons-material/CakeOutlined';
import CalendarMonthOutlinedIcon from '@mui/icons-material/CalendarMonthOutlined';
import DashboardOutlinedIcon from '@mui/icons-material/DashboardOutlined';
import EventAvailableOutlinedIcon from '@mui/icons-material/EventAvailableOutlined';
import EventNoteOutlinedIcon from '@mui/icons-material/EventNoteOutlined';
import FactCheckOutlinedIcon from '@mui/icons-material/FactCheckOutlined';
import FolderOutlinedIcon from '@mui/icons-material/FolderOutlined';
import FolderSpecialOutlinedIcon from '@mui/icons-material/FolderSpecialOutlined';
import ForumOutlinedIcon from '@mui/icons-material/ForumOutlined';
import HistoryOutlinedIcon from '@mui/icons-material/HistoryOutlined';
import NotificationsNoneOutlinedIcon from '@mui/icons-material/NotificationsNoneOutlined';
import PeopleOutlineIcon from '@mui/icons-material/PeopleOutline';
import ReceiptLongOutlinedIcon from '@mui/icons-material/ReceiptLongOutlined';
import SecurityOutlinedIcon from '@mui/icons-material/SecurityOutlined';
import SummarizeOutlinedIcon from '@mui/icons-material/SummarizeOutlined';
import SupportAgentOutlinedIcon from '@mui/icons-material/SupportAgentOutlined';
import ConfirmationNumberOutlinedIcon from '@mui/icons-material/ConfirmationNumberOutlined';
import TaskAltOutlinedIcon from '@mui/icons-material/TaskAltOutlined';
import TimelineOutlinedIcon from '@mui/icons-material/TimelineOutlined';
import TimerOutlinedIcon from '@mui/icons-material/TimerOutlined';
import TuneOutlinedIcon from '@mui/icons-material/TuneOutlined';
import VideoCallOutlinedIcon from '@mui/icons-material/VideoCallOutlined';
import WorkOutlineIcon from '@mui/icons-material/WorkOutline';
import GroupsOutlinedIcon from '@mui/icons-material/GroupsOutlined';

export type MenuPortal = 'internal' | 'client';

export interface MenuCategoryConfig {
  id: string;
  label: string;
  order: number;
  iconKey: string;
  portal?: MenuPortal;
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
  parentId?: string;
  portal?: MenuPortal;
  /** Optional route prefixes that should also highlight this menu item. */
  activeMatchPrefixes?: string[];
}

export const MENU_CATEGORIES: MenuCategoryConfig[] = [
  { id: 'overview', label: 'Overview', order: 1, iconKey: 'dashboard', portal: 'internal' },
  { id: 'organization', label: 'Organization Management', order: 2, iconKey: 'organization', portal: 'internal' },
  { id: 'project_task', label: 'Project & Work Management', order: 3, iconKey: 'projects', portal: 'internal' },
  { id: 'hr_attendance', label: 'HR & Attendance Management', order: 4, iconKey: 'hr', portal: 'internal' },
  { id: 'communication', label: 'Communication & Collaboration', order: 5, iconKey: 'chat', portal: 'internal' },
  { id: 'documents_finance', label: 'Documents & Finance', order: 6, iconKey: 'documents', portal: 'internal' },
  { id: 'reports_analytics', label: 'Reports & Analytics', order: 7, iconKey: 'analytics', portal: 'internal' },
  { id: 'admin_security', label: 'Administration & Security', order: 8, iconKey: 'security', portal: 'internal' },
];

export const MENU_ITEMS: MenuItemConfig[] = [
  {
    id: 'dashboard_management',
    label: 'Management Dashboard',
    groupId: 'overview',
    route: '/dashboard/management',
    iconKey: 'dashboard',
    order: 1,
    active: true,
    permission: 'dashboard.management.view',
  },
  {
    id: 'dashboard_hr',
    label: 'HR Dashboard',
    groupId: 'overview',
    route: '/dashboard/hr',
    iconKey: 'dashboard',
    order: 2,
    active: true,
    permission: 'dashboard.hr.view',
  },
  {
    id: 'dashboard_project_manager',
    label: 'Project Manager Dashboard',
    groupId: 'overview',
    route: '/dashboard/project-manager',
    iconKey: 'dashboard',
    order: 3,
    active: true,
    permission: 'dashboard.project_manager.view',
  },
  {
    id: 'dashboard_team_leader',
    label: 'Team Leader Dashboard',
    groupId: 'overview',
    route: '/dashboard/team-leader',
    iconKey: 'dashboard',
    order: 4,
    active: true,
    permission: 'dashboard.team_leader.view',
  },
  {
    id: 'dashboard_employee',
    label: 'Employee Dashboard',
    groupId: 'overview',
    route: '/dashboard/employee',
    iconKey: 'dashboard',
    order: 5,
    active: true,
    permission: 'dashboard.employee.view',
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
    id: 'clients',
    label: 'Client Master',
    groupId: 'organization',
    route: '/clients',
    iconKey: 'clients',
    order: 3,
    active: true,
    permission: 'client.read',
  },
  {
    id: 'client_portal',
    label: 'Client Portal',
    groupId: 'organization',
    route: '/client-portal',
    iconKey: 'client_portal',
    order: 4,
    active: true,
    permission: 'client_portal.view',
  },
  {
    id: 'projects',
    label: 'Project Master',
    groupId: 'project_task',
    route: '/projects',
    iconKey: 'projects',
    order: 1,
    active: true,
    permission: 'project.read',
  },
  {
    id: 'project_assignments',
    label: 'Project Assignments',
    groupId: 'project_task',
    route: '/project-assignments',
    iconKey: 'project_assignments',
    order: 2,
    active: true,
    permission: 'project.assignment.read',
  },
  {
    id: 'tasks',
    label: 'Tasks',
    groupId: 'project_task',
    route: '/tasks',
    iconKey: 'tasks',
    order: 3,
    active: true,
    permission: 'task.read',
    activeMatchPrefixes: ['/tasks/'],
  },
  {
    id: 'tickets',
    label: 'Ticketing System',
    groupId: 'project_task',
    route: '/tickets',
    iconKey: 'tickets',
    order: 4,
    active: true,
    permission: 'ticket.read',
  },
  {
    id: 'time_tracking',
    label: 'Time Tracking',
    groupId: 'project_task',
    route: '/time-tracking',
    iconKey: 'time_tracking',
    order: 5,
    active: true,
    permission: 'time_entry.read',
  },
  {
    id: 'timesheets',
    label: 'Timesheets',
    groupId: 'project_task',
    route: '/timesheets',
    iconKey: 'timesheets',
    order: 6,
    active: true,
    permission: 'timesheet.read',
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
    id: 'holidays',
    label: 'Holiday Calendar',
    groupId: 'hr_attendance',
    route: '/holidays',
    iconKey: 'holidays',
    order: 3,
    active: true,
    anyPermissions: ['attendance.read', 'holiday.manage', 'hr.config.read'],
  },
  {
    id: 'celebrations',
    label: 'Work Anniversaries & Birthdays',
    groupId: 'hr_attendance',
    route: '/celebrations',
    iconKey: 'celebrations',
    order: 4,
    active: true,
    permission: 'hr.celebrations.read',
  },
  {
    id: 'hr_config',
    label: 'HR & Attendance Configuration',
    groupId: 'hr_attendance',
    route: '/hr-config',
    iconKey: 'hr_config',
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
    iconKey: 'chat',
    order: 1,
    active: true,
    anyPermissions: ['chat.project', 'chat.task'],
  },
  {
    id: 'meetings',
    label: 'Meetings',
    groupId: 'communication',
    route: '/meetings',
    iconKey: 'meetings',
    order: 2,
    active: true,
    permission: 'meeting.read',
  },
  {
    id: 'events_recorder',
    label: 'Events Recorder',
    groupId: 'communication',
    route: '/events-recorder',
    iconKey: 'events_recorder',
    order: 3,
    active: true,
    permission: 'events.read',
  },
  {
    id: 'notifications',
    label: 'Notifications & Reminders',
    groupId: 'communication',
    route: '/notifications',
    iconKey: 'notifications',
    order: 4,
    active: true,
  },
  {
    id: 'project_repository',
    label: 'Project Repository',
    groupId: 'documents_finance',
    route: '/project-repository',
    iconKey: 'project_repository',
    order: 1,
    active: true,
    permission: 'document.read',
  },
  {
    id: 'reimbursements',
    label: 'Reimbursements',
    groupId: 'documents_finance',
    route: '/reimbursements',
    iconKey: 'reimbursements',
    order: 2,
    active: true,
    permission: 'reimbursement.read',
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
    case 'clients':
      return <BusinessOutlinedIcon fontSize="small" />;
    case 'client_portal':
      return <SupportAgentOutlinedIcon fontSize="small" />;
    case 'projects':
      return <FolderOutlinedIcon fontSize="small" />;
    case 'project_assignments':
      return <AssignmentIndOutlinedIcon fontSize="small" />;
    case 'tasks':
      return <TaskAltOutlinedIcon fontSize="small" />;
    case 'tickets':
      return <ConfirmationNumberOutlinedIcon fontSize="small" />;
    case 'time_tracking':
      return <TimerOutlinedIcon fontSize="small" />;
    case 'timesheets':
      return <FactCheckOutlinedIcon fontSize="small" />;
    case 'hr':
      return <WorkOutlineIcon fontSize="small" />;
    case 'attendance':
      return <EventAvailableOutlinedIcon fontSize="small" />;
    case 'attendance_master':
      return <EventNoteOutlinedIcon fontSize="small" />;
    case 'holidays':
      return <CalendarMonthOutlinedIcon fontSize="small" />;
    case 'celebrations':
      return <CakeOutlinedIcon fontSize="small" />;
    case 'hr_config':
      return <TuneOutlinedIcon fontSize="small" />;
    case 'chat':
      return <ForumOutlinedIcon fontSize="small" />;
    case 'meetings':
      return <VideoCallOutlinedIcon fontSize="small" />;
    case 'events_recorder':
      return <TimelineOutlinedIcon fontSize="small" />;
    case 'notifications':
      return <NotificationsNoneOutlinedIcon fontSize="small" />;
    case 'documents':
    case 'project_repository':
      return <FolderSpecialOutlinedIcon fontSize="small" />;
    case 'reimbursements':
      return <ReceiptLongOutlinedIcon fontSize="small" />;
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

export const getActiveMenuItems = (portal: MenuPortal = 'internal'): MenuItemConfig[] =>
  MENU_ITEMS.filter((item) => item.active && (item.portal ?? 'internal') === portal);

export const getCategorizedMenus = (
  categories: MenuCategoryConfig[] = MENU_CATEGORIES,
  items: MenuItemConfig[] = getActiveMenuItems('internal'),
  portal: MenuPortal = 'internal'
): Array<{ category: MenuCategoryConfig; items: MenuItemConfig[] }> => {
  const sortedCategories = [...categories]
    .filter((c) => (c.portal ?? 'internal') === portal)
    .sort((a, b) => a.order - b.order);
  return sortedCategories
    .map((category) => ({
      category,
      items: items
        .filter((item) => item.groupId === category.id && !item.parentId)
        .sort((a, b) => a.order - b.order),
    }))
    .filter((group) => group.items.length > 0);
};

export const validateFrontendMenuRegistry = (): boolean => {
  const categoryIds = new Set(MENU_CATEGORIES.map((c) => c.id));
  const itemIds = new Set(MENU_ITEMS.map((i) => i.id));
  const seenIds = new Set<string>();
  const seenRoutes = new Set<string>();
  for (const item of MENU_ITEMS) {
    if (seenIds.has(item.id)) {
      throw new Error(`Duplicate menu id in frontend registry: ${item.id}`);
    }
    seenIds.add(item.id);
    if (seenRoutes.has(item.route)) {
      throw new Error(`Duplicate menu route in frontend registry: ${item.route}`);
    }
    seenRoutes.add(item.route);
    if (!categoryIds.has(item.groupId)) {
      throw new Error(`Frontend menu item "${item.id}" references unknown groupId "${item.groupId}"`);
    }
    if (item.parentId && (item.parentId === item.id || !itemIds.has(item.parentId))) {
      throw new Error(`Frontend menu item "${item.id}" has invalid parentId "${item.parentId}"`);
    }
  }
  return true;
};

validateFrontendMenuRegistry();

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
