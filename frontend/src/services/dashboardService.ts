import { apiClient } from './api';
import { ApiEnvelope } from './healthService';

export type DashboardRoleView = 'super_admin' | 'hr' | 'project_manager' | 'employee';

export interface SuperAdminDashboardData {
  view: 'super_admin';
  summary: {
    totalEmployees: number;
    activeEmployees: number;
    inactiveEmployees: number;
    totalDepartments: number;
    activeProjects: number;
    completedProjects: number;
    pendingTasks: number;
    pendingLeaveRequests: number;
  };
  attendanceOverview: Array<{ status: string; count: number }>;
  projectProgress: Array<{
    _id: string;
    name: string;
    code: string;
    progress: number;
    status: string;
  }>;
  recentActivities: Array<{
    _id: string;
    action: string;
    entityType: string;
    createdAt: string;
    actor?: { firstName?: string; lastName?: string; email?: string };
  }>;
}

export interface HrDashboardData {
  view: 'hr';
  summary: {
    totalEmployees: number;
    activeEmployees: number;
    todayAttendanceCount: number;
    attendancePercentage: number;
    pendingLeaveRequests: number;
  };
  leaveBreakdown: Array<{ status: string; count: number }>;
  monthlyAttendanceTrend: Array<{
    month: string;
    present: number;
    late: number;
    total: number;
  }>;
  departmentDistribution: Array<{ department: string; count: number }>;
}

export interface ProjectManagerDashboardData {
  view: 'project_manager';
  summary: {
    assignedProjectsCount: number;
    avgCompletionPercentage: number;
    pendingTasks: number;
    overdueTasks: number;
  };
  projects: Array<{
    _id: string;
    name: string;
    code: string;
    status: string;
    progress: number;
  }>;
  teamWorkload: Array<{ _id: string; name: string; openTasks: number }>;
}

export interface EmployeeDashboardData {
  view: 'employee';
  summary: {
    assignedTasksCount: number;
    upcomingDeadlinesCount: number;
    todayStatus: string;
    unreadNotificationsCount: number;
  };
  assignedTasks: Array<{
    _id: string;
    title: string;
    status: string;
    priority: string;
    dueDate?: string;
    projectId?: { name?: string; code?: string };
  }>;
  leaveBalances: Array<{
    _id: string;
    allocatedDays: number;
    usedDays: number;
    pendingDays: number;
    leaveTypeId?: { name?: string; code?: string };
  }>;
  recentNotifications: Array<{
    _id: string;
    title: string;
    message: string;
    isRead: boolean;
    createdAt: string;
  }>;
}

export type DashboardData =
  | SuperAdminDashboardData
  | HrDashboardData
  | ProjectManagerDashboardData
  | EmployeeDashboardData;

export const dashboardService = {
  async getOverview(): Promise<DashboardData> {
    const res = await apiClient.get<ApiEnvelope<DashboardData>>('/dashboard');
    return res.data.data;
  },
};
