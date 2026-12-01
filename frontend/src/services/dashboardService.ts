import { apiClient } from './api';
import { ApiEnvelope } from './healthService';

export type DashboardRoleView =
  | 'director'
  | 'hr'
  | 'project_manager'
  | 'team_leader'
  | 'employee';

export type DashboardDateRange =
  | 'today'
  | 'this_week'
  | 'this_month'
  | 'prev_month'
  | 'this_quarter'
  | 'this_year'
  | 'custom';

export interface DashboardFilterParams {
  view?: DashboardRoleView;
  dateRange?: DashboardDateRange;
  startDate?: string;
  endDate?: string;
  departmentId?: string;
  projectId?: string;
  managerId?: string;
  teamLeaderId?: string;
  employeeId?: string;
}

export interface DashboardAlertItem {
  id: string;
  title: string;
  count: number;
  priority: 'high' | 'medium' | 'info';
  module: string;
  description: string;
  actionPath: string;
}

export interface WaterfallPoint {
  step: string;
  value: number;
  type: 'total' | 'positive' | 'negative';
}

export interface WeekdayHeatmapRow {
  day: string;
  present: number;
  halfDay: number;
  absent: number;
  total: number;
}

export interface DashboardBaseMeta {
  view: DashboardRoleView;
  allowedViews: DashboardRoleView[];
  period: {
    dateRange: string;
    label: string;
    startKey: string;
    endKey: string;
    workingDays: number;
  };
  filterOptions: {
    departments: Array<{ _id: string; name: string; code: string }>;
    projects: Array<{ _id: string; name: string; code: string }>;
    managers: Array<{ _id: string; name: string; designation?: string }>;
  };
}

export interface DirectorDashboardData extends DashboardBaseMeta {
  view: 'director';
  summary: {
    totalEmployees: number;
    activeEmployees: number;
    onLeaveEmployees: number;
    inactiveEmployees: number;
    joinersCount: number;
    joinersDeltaPct: number | null;
    exitsCount: number;
    exitsDeltaPct: number | null;
    totalDepartments: number;
    totalProjects: number;
    activeProjects: number;
    completedProjects: number;
    onHoldProjects: number;
    delayedProjects: number;
    avgProjectCompletion: number;
    totalTasks: number;
    completedTasks: number;
    inProgressTasks: number;
    inReviewTasks: number;
    overdueTasks: number;
    blockedTasks: number;
    attendanceRate: number;
    missingCheckouts: number;
    allocatedHours: number;
    availableHours: number;
    actualTrackedHours: number;
    trackedHoursDeltaPct: number | null;
    billableHours: number;
    nonBillableHours: number;
    utilizationPct: number;
    totalPendingApprovals: number;
    pendingLeaves: number;
    pendingTimesheets: number;
    pendingReimbursements: number;
    pendingTimeEntries: number;
    openTickets: number;
    overdueTickets: number;
    reimbursementPendingAmount: number;
    reimbursementPaidAmount: number;
  };
  headcountWaterfall: WaterfallPoint[];
  departmentDistribution: Array<{ departmentId?: string; department: string; count: number }>;
  projectStatusDistribution: Array<{ status: string; count: number }>;
  taskStatusDistribution: Array<{ status: string; label: string; count: number }>;
  estimatedVsActualProjects: Array<{
    projectId: string;
    code: string;
    name: string;
    estimatedHours: number;
    actualHours: number;
    progress: number;
    status: string;
  }>;
  taskStatusByProject: Array<{
    projectId: string;
    code: string;
    name: string;
    todo: number;
    in_progress: number;
    in_review: number;
    completed: number;
  }>;
  overdueTasksByProject: Array<{
    projectId: string;
    code: string;
    name: string;
    overdueCount: number;
  }>;
  billableBreakdown: Array<{ type: string; hours: number }>;
  weeklyHoursTrend: Array<{ date: string; hours: number; billableHours: number }>;
  todayAttendance: Array<{ status: string; count: number }>;
  weekdayHeatmap: WeekdayHeatmapRow[];
  pendingApprovalsBreakdown: Array<{ module: string; count: number; path: string }>;
  ticketTrend: Array<{ date: string; created: number; resolved: number }>;
  reimbursementsByCategory: Array<{ category: string; amount: number; count: number }>;
  reimbursementMonthlyTrend: Array<{ month: string; totalAmount: number; paidAmount: number }>;
  upcomingMeetings: Array<{
    _id: string;
    title: string;
    meetingType: string;
    startTime: string;
    endTime: string;
    locationOrLink?: string;
  }>;
  upcomingMilestones: Array<{
    _id: string;
    title: string;
    dueDate: string;
    status: string;
    projectId?: { _id: string; name: string; code: string };
  }>;
  alerts: DashboardAlertItem[];
  recentActivities: Array<{
    _id: string;
    action: string;
    entityType: string;
    createdAt: string;
    actor?: { firstName?: string; lastName?: string; email?: string };
  }>;
}

export interface HrDashboardData extends DashboardBaseMeta {
  view: 'hr';
  summary: {
    totalEmployees: number;
    activeEmployees: number;
    inactiveEmployees: number;
    onLeaveEmployees: number;
    joinersCount: number;
    joinersDeltaPct: number | null;
    exitsCount: number;
    exitsDeltaPct: number | null;
    todayAttendanceCount: number;
    todayAttendancePct: number;
    periodAttendancePct: number;
    todayAbsent: number;
    onLeaveTodayCount: number;
    todayLate: number;
    todayHalfDay: number;
    missingCheckoutsToday: number;
    pendingLeaveRequests: number;
    approvedLeaveRequests: number;
    rejectedLeaveRequests: number;
  };
  headcountWaterfall: WaterfallPoint[];
  departmentDistribution: Array<{ departmentId?: string; department: string; count: number }>;
  departmentAttendance: Array<{
    department: string;
    present: number;
    late: number;
    halfDay: number;
    absent: number;
    attendancePct: number;
  }>;
  monthlyAttendanceTrend: Array<{
    month: string;
    present: number;
    late: number;
    halfDay: number;
    absent: number;
    total: number;
  }>;
  weekdayHeatmap: WeekdayHeatmapRow[];
  leaveBreakdown: Array<{ status: string; count: number }>;
  leaveByType: Array<{ leaveType: string; count: number; days: number }>;
  leaveBalancesOverview: Array<{
    leaveType: string;
    allocated: number;
    used: number;
    pending: number;
  }>;
  joinExitMonthlyTrend: Array<{ month: string; joiners: number }>;
  upcomingHolidays: Array<{
    _id: string;
    name: string;
    dateKey: string;
    type: string;
    isOptional: boolean;
  }>;
  upcomingBirthdays: Array<{
    employeeId: string;
    firstName: string;
    lastName: string;
    designation: string;
    departmentName?: string;
    daysUntil: number;
  }>;
  upcomingAnniversaries: Array<{
    employeeId: string;
    firstName: string;
    lastName: string;
    designation: string;
    yearsOfService?: number;
    daysUntil: number;
  }>;
  alerts: DashboardAlertItem[];
}

export interface ProjectManagerDashboardData extends DashboardBaseMeta {
  view: 'project_manager';
  summary: {
    assignedProjectsCount: number;
    activeProjects: number;
    delayedProjects: number;
    avgCompletionPercentage: number;
    completedTasks: number;
    inProgressTasks: number;
    pendingTasks: number;
    overdueTasks: number;
    pendingTimesheets: number;
    openTickets: number;
  };
  projects: Array<{
    _id: string;
    name: string;
    code: string;
    status: string;
    progress: number;
    endDate?: string;
  }>;
  estimatedVsActualProjects: Array<{
    projectId: string;
    code: string;
    name: string;
    estimatedHours: number;
    actualHours: number;
    progress: number;
  }>;
  taskStatusByProject: Array<{
    code: string;
    name: string;
    todo: number;
    in_progress: number;
    in_review: number;
    completed: number;
  }>;
  teamWorkload: Array<{ _id: string; name: string; openTasks: number }>;
  upcomingMilestones: Array<{
    _id: string;
    title: string;
    dueDate: string;
    status: string;
    projectId?: { name: string; code: string };
  }>;
  upcomingMeetings: Array<{
    _id: string;
    title: string;
    meetingType: string;
    startTime: string;
    locationOrLink?: string;
  }>;
}

export interface TeamLeaderDashboardData extends DashboardBaseMeta {
  view: 'team_leader';
  summary: {
    teamStrength: number;
    todayPresent: number;
    missingCheckouts: number;
    completedTasks: number;
    activeTasks: number;
    overdueTasks: number;
    trackedHours: number;
    pendingTimesheets: number;
    openTickets: number;
  };
  todayAttendance: Array<{ status: string; count: number }>;
  taskStatusDistribution: Array<{ status: string; label: string; count: number }>;
  upcomingDeadlines: Array<{
    _id: string;
    title: string;
    status: string;
    priority: string;
    dueDate?: string;
    projectId?: { name?: string; code?: string };
    assigneeId?: { firstName?: string; lastName?: string };
  }>;
}

export interface EmployeeDashboardData extends DashboardBaseMeta {
  view: 'employee';
  summary: {
    assignedTasksCount: number;
    assignedProjectsCount: number;
    upcomingDeadlinesCount: number;
    todayStatus: string;
    unreadNotificationsCount: number;
    todayTrackedHours: number;
    periodTrackedHours: number;
    timesheetStatus: string;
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
  activeTimer: {
    _id: string;
    description: string;
    status: string;
    startedAt: string;
    projectId?: { name?: string; code?: string };
  } | null;
  upcomingMeetings: Array<{
    _id: string;
    title: string;
    meetingType: string;
    startTime: string;
    locationOrLink?: string;
  }>;
  upcomingReminders: Array<{
    _id: string;
    title: string;
    remindAt: string;
    status: string;
  }>;
}

export type DashboardData =
  | DirectorDashboardData
  | HrDashboardData
  | ProjectManagerDashboardData
  | TeamLeaderDashboardData
  | EmployeeDashboardData;

const VIEW_ENDPOINT_MAP: Record<DashboardRoleView, string> = {
  director: '/dashboard/management',
  hr: '/dashboard/hr',
  project_manager: '/dashboard/project-manager',
  team_leader: '/dashboard/team-leader',
  employee: '/dashboard/employee',
};

export const dashboardService = {
  async getOverview(params: DashboardFilterParams = {}): Promise<DashboardData> {
    const { view, ...rest } = params;
    const cleanParams = Object.fromEntries(
      Object.entries(rest).filter(([, v]) => v !== undefined && v !== '')
    );
    const endpoint = view ? VIEW_ENDPOINT_MAP[view] : '/dashboard';
    const res = await apiClient.get<ApiEnvelope<DashboardData>>(endpoint, {
      params: cleanParams,
    });
    return res.data.data;
  },
};
