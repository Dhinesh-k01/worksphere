import { Types } from 'mongoose';
import {
  ActiveTimer,
  Attendance,
  AuditLog,
  Department,
  Employee,
  EmployeeLeaveBalance,
  Holiday,
  LeaveRequest,
  Meeting,
  Notification,
  OrganizationalEvent,
  Project,
  ProjectAssignment,
  ProjectMilestone,
  Reimbursement,
  Reminder,
  Task,
  Ticket,
  TimeEntry,
  Timesheet,
} from '../models/index.js';
import { PERMISSIONS } from '../config/permissions.js';
import { AuthenticatedUser } from '../types/auth.types.js';
import { ApiError } from '../utils/ApiError.js';
import { getOrgDateKey, getOrgTimeParts } from '../utils/orgTime.js';
import { DashboardFilterQuery } from '../validators/dashboard.validator.js';
import { cacheService } from './cache.service.js';
import { celebrationsService } from './celebrations.service.js';

export type DashboardRoleView =
  | 'director'
  | 'hr'
  | 'project_manager'
  | 'team_leader'
  | 'employee';

export interface ResolvedDateRange {
  dateRange: string;
  label: string;
  startKey: string;
  endKey: string;
  startDate: Date;
  endDate: Date;
  prevStartKey: string;
  prevEndKey: string;
  prevStartDate: Date;
  prevEndDate: Date;
  workingDays: number;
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

const OPEN_TICKET_STATUSES: Array<
  'open' | 'assigned' | 'in_progress' | 'waiting_for_response' | 'on_hold' | 'reopened'
> = [
  'open',
  'assigned',
  'in_progress',
  'waiting_for_response',
  'on_hold',
  'reopened',
];

const toUtcStartOfDay = (dateKey: string): Date => new Date(`${dateKey}T00:00:00.000Z`);
const toUtcEndOfDay = (dateKey: string): Date => new Date(`${dateKey}T23:59:59.999Z`);

const addDaysKey = (dateKey: string, delta: number): string => {
  const d = toUtcStartOfDay(dateKey);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
};

const countWeekdaysBetween = (startKey: string, endKey: string, holidayKeys: Set<string>): number => {
  let count = 0;
  let cur = startKey;
  let guard = 0;
  while (cur <= endKey && guard < 400) {
    const day = toUtcStartOfDay(cur).getUTCDay();
    if (day !== 0 && day !== 6 && !holidayKeys.has(cur)) {
      count += 1;
    }
    cur = addDaysKey(cur, 1);
    guard += 1;
  }
  return Math.max(1, count);
};

export const resolveDateRange = (
  query: Partial<DashboardFilterQuery> = {},
  holidayKeys: Set<string> = new Set()
): ResolvedDateRange => {
  const todayKey = getOrgDateKey(new Date());
  const [y, m] = todayKey.split('-').map(Number);
  const range = query.dateRange ?? 'this_month';

  let startKey = `${y}-${String(m).padStart(2, '0')}-01`;
  let endKey = todayKey;
  let label = 'This Month';

  if (range === 'today') {
    startKey = todayKey;
    endKey = todayKey;
    label = 'Today';
  } else if (range === 'this_week') {
    const weekday = getOrgTimeParts(new Date()).weekday;
    const mondayOffset = weekday === 0 ? -6 : 1 - weekday;
    startKey = addDaysKey(todayKey, mondayOffset);
    endKey = todayKey;
    label = 'This Week';
  } else if (range === 'prev_month') {
    const prevMonthEnd = new Date(Date.UTC(y, m - 1, 0));
    const prevMonthStart = new Date(Date.UTC(prevMonthEnd.getUTCFullYear(), prevMonthEnd.getUTCMonth(), 1));
    startKey = prevMonthStart.toISOString().slice(0, 10);
    endKey = prevMonthEnd.toISOString().slice(0, 10);
    label = 'Previous Month';
  } else if (range === 'this_quarter') {
    const qStartMonth = Math.floor((m - 1) / 3) * 3 + 1;
    startKey = `${y}-${String(qStartMonth).padStart(2, '0')}-01`;
    endKey = todayKey;
    label = 'This Quarter';
  } else if (range === 'this_year') {
    startKey = `${y}-01-01`;
    endKey = todayKey;
    label = 'This Year';
  } else if (range === 'custom' && query.startDate && query.endDate) {
    startKey = query.startDate <= query.endDate ? query.startDate : query.endDate;
    endKey = query.startDate <= query.endDate ? query.endDate : query.startDate;
    label = `${startKey} to ${endKey}`;
  }

  const spanDays = Math.max(
    1,
    Math.round(
      (toUtcStartOfDay(endKey).getTime() - toUtcStartOfDay(startKey).getTime()) / 86_400_000
    ) + 1
  );
  const prevEndKey = addDaysKey(startKey, -1);
  const prevStartKey = addDaysKey(prevEndKey, -(spanDays - 1));

  return {
    dateRange: range,
    label,
    startKey,
    endKey,
    startDate: toUtcStartOfDay(startKey),
    endDate: toUtcEndOfDay(endKey),
    prevStartKey,
    prevEndKey,
    prevStartDate: toUtcStartOfDay(prevStartKey),
    prevEndDate: toUtcEndOfDay(prevEndKey),
    workingDays: countWeekdaysBetween(startKey, endKey, holidayKeys),
  };
};

const getAllowedViews = (user: AuthenticatedUser): DashboardRoleView[] => {
  const roles = new Set(user.roles ?? []);
  const perms = new Set(user.permissions ?? []);

  if (
    roles.has('client') ||
    (perms.has('client_portal.view') && !perms.has('employee.read') && !perms.has('project.read'))
  ) {
    return [];
  }

  const allowed: DashboardRoleView[] = [];
  if (perms.has(PERMISSIONS.DASHBOARD_MANAGEMENT_VIEW)) {
    allowed.push('director');
  }
  if (perms.has(PERMISSIONS.DASHBOARD_HR_VIEW)) {
    allowed.push('hr');
  }
  if (perms.has(PERMISSIONS.DASHBOARD_PROJECT_MANAGER_VIEW)) {
    allowed.push('project_manager');
  }
  if (perms.has(PERMISSIONS.DASHBOARD_TEAM_LEADER_VIEW)) {
    allowed.push('team_leader');
  }
  if (perms.has(PERMISSIONS.DASHBOARD_EMPLOYEE_VIEW)) {
    allowed.push('employee');
  }

  return allowed;
};

export const resolveDashboardView = (
  user: AuthenticatedUser,
  requestedView?: DashboardRoleView
): DashboardRoleView => {
  const allowed = getAllowedViews(user);
  if (allowed.length === 0) {
    throw new ApiError(403, 'You do not have permission to access any dashboard');
  }
  if (requestedView) {
    if (!allowed.includes(requestedView)) {
      throw new ApiError(403, `You are not authorized to access the ${requestedView} dashboard`);
    }
    return requestedView;
  }
  return allowed[0];
};

const toObjectId = (id?: string) => (id && Types.ObjectId.isValid(id) ? new Types.ObjectId(id) : undefined);

const pctDelta = (current: number, previous: number): number | null => {
  if (previous === 0) return current > 0 ? 100 : 0;
  return Math.round(((current - previous) / previous) * 1000) / 10;
};

export class DashboardService {
  async getDashboard(
    user: AuthenticatedUser,
    query: DashboardFilterQuery,
    forcedView?: DashboardRoleView
  ) {
    const view = resolveDashboardView(user, forcedView ?? query.view);
    const allowedViews = getAllowedViews(user);
    const todayKey = getOrgDateKey(new Date());

    const holidays = await Holiday.find({ status: 'active' }).select('dateKey').lean();
    const holidayKeys = new Set(holidays.map((h) => h.dateKey));
    const range = resolveDateRange(query, holidayKeys);

    const filterKey = JSON.stringify({
      view,
      dateRange: range.dateRange,
      startKey: range.startKey,
      endKey: range.endKey,
      departmentId: query.departmentId ?? '',
      projectId: query.projectId ?? '',
      managerId: query.managerId ?? '',
      teamLeaderId: query.teamLeaderId ?? '',
      employeeId: view === 'employee' ? user.employeeId ?? '' : query.employeeId ?? '',
    });

    const scopeId =
      view === 'director' || view === 'hr'
        ? 'org'
        : view === 'employee'
          ? user.userId
          : user.employeeId ?? user.userId;

    const { value } = await cacheService.getOrSet(
      `ws:dashboard:v2:${scopeId}:${Buffer.from(filterKey).toString('base64url')}`,
      45,
      async () => {
        const filterOptions = await this.getFilterOptions(view);
        if (view === 'director') {
          return {
            view,
            allowedViews,
            period: {
              dateRange: range.dateRange,
              label: range.label,
              startKey: range.startKey,
              endKey: range.endKey,
              workingDays: range.workingDays,
            },
            filterOptions,
            ...(await this.getDirectorDashboard(todayKey, range, query)),
          };
        }
        if (view === 'hr') {
          return {
            view,
            allowedViews,
            period: {
              dateRange: range.dateRange,
              label: range.label,
              startKey: range.startKey,
              endKey: range.endKey,
              workingDays: range.workingDays,
            },
            filterOptions,
            ...(await this.getHrDashboard(todayKey, range, query)),
          };
        }
        if (view === 'project_manager') {
          return {
            view,
            allowedViews,
            period: {
              dateRange: range.dateRange,
              label: range.label,
              startKey: range.startKey,
              endKey: range.endKey,
              workingDays: range.workingDays,
            },
            filterOptions,
            ...(await this.getProjectManagerDashboard(todayKey, range, query, user.employeeId)),
          };
        }
        if (view === 'team_leader') {
          return {
            view,
            allowedViews,
            period: {
              dateRange: range.dateRange,
              label: range.label,
              startKey: range.startKey,
              endKey: range.endKey,
              workingDays: range.workingDays,
            },
            filterOptions,
            ...(await this.getTeamLeaderDashboard(todayKey, range, query, user.employeeId)),
          };
        }
        return {
          view,
          allowedViews,
          period: {
            dateRange: range.dateRange,
            label: range.label,
            startKey: range.startKey,
            endKey: range.endKey,
            workingDays: range.workingDays,
          },
          filterOptions: { departments: [], projects: [], managers: [] },
          ...(await this.getEmployeeDashboard(user.userId, user.employeeId, todayKey, range)),
        };
      }
    );

    return value;
  }

  private async getFilterOptions(view: DashboardRoleView) {
    if (view === 'employee') {
      return { departments: [], projects: [], managers: [] };
    }
    const [departments, projects, managers] = await Promise.all([
      Department.find({ isActive: true }).select('name code').sort({ name: 1 }).lean(),
      Project.find({ status: { $ne: 'cancelled' } })
        .select('name code status managerId')
        .sort({ name: 1 })
        .limit(100)
        .lean(),
      Employee.find({ employmentStatus: 'active' })
        .select('firstName lastName designation')
        .sort({ firstName: 1 })
        .limit(100)
        .lean(),
    ]);
    return {
      departments: departments.map((d) => ({ _id: String(d._id), name: d.name, code: d.code })),
      projects: projects.map((p) => ({ _id: String(p._id), name: p.name, code: p.code })),
      managers: managers.map((m) => ({
        _id: String(m._id),
        name: `${m.firstName} ${m.lastName}`.trim(),
        designation: m.designation,
      })),
    };
  }

  private async buildScopedEmployeeIds(query: DashboardFilterQuery): Promise<Types.ObjectId[] | null> {
    const deptObjId = toObjectId(query.departmentId);
    const empObjId = toObjectId(query.employeeId);
    if (!deptObjId && !empObjId) return null;
    const filter: Record<string, unknown> = {};
    if (deptObjId) filter.departmentId = deptObjId;
    if (empObjId) filter._id = empObjId;
    const rows = await Employee.find(filter).select('_id').lean();
    return rows.map((r) => r._id as Types.ObjectId);
  }

  private buildProjectMatch(query: DashboardFilterQuery): Record<string, unknown> {
    const match: Record<string, unknown> = {};
    const projId = toObjectId(query.projectId);
    const deptId = toObjectId(query.departmentId);
    const mgrId = toObjectId(query.managerId);
    const tlId = toObjectId(query.teamLeaderId);
    if (projId) match._id = projId;
    if (deptId) match.departmentId = deptId;
    if (mgrId) match.managerId = mgrId;
    if (tlId) match.teamLeaderId = tlId;
    return match;
  }

  private async getDirectorDashboard(
    todayKey: string,
    range: ResolvedDateRange,
    query: DashboardFilterQuery
  ) {
    const now = new Date();
    const scopedEmpIds = await this.buildScopedEmployeeIds(query);
    const empScopeMatch = scopedEmpIds ? { _id: { $in: scopedEmpIds } } : {};
    const empRefMatch = scopedEmpIds ? { employeeId: { $in: scopedEmpIds } } : {};
    const projectMatch = this.buildProjectMatch(query);

    const matchingProjects = await Project.find(projectMatch)
      .select('name code status progress estimatedHours endDate managerId departmentId')
      .lean();
    const projectIds = matchingProjects.map((p) => p._id as Types.ObjectId);
    const taskProjectFilter =
      Object.keys(projectMatch).length > 0 ? { projectId: { $in: projectIds } } : {};

    const [
      employeeStatusAgg,
      joinersCount,
      prevJoinersCount,
      exitsCount,
      prevExitsCount,
      totalDepartments,
      deptHeadcountAgg,
      taskStatusAgg,
      overdueTasksCount,
      projectHoursAgg,
      taskByProjectAgg,
      overdueByProjectAgg,
      assignmentStatsAgg,
      timeSummaryAgg,
      prevTimeSummaryAgg,
      weeklyHoursTrend,
      attendancePeriodAgg,
      todayAttendanceAgg,
      missingCheckoutsCount,
      weekdayAttendanceAgg,
      pendingLeaves,
      pendingTimesheets,
      pendingReimbursements,
      pendingTimeEntries,
      openTicketsAgg,
      overdueTicketsCount,
      ticketTrendAgg,
      reimbursementCatAgg,
      reimbursementStatusAgg,
      reimbursementMonthlyAgg,
      upcomingMeetings,
      upcomingMilestones,
      recentActivities,
    ] = await Promise.all([
      Employee.aggregate([
        { $match: empScopeMatch },
        { $group: { _id: '$employmentStatus', count: { $sum: 1 } } },
      ]),
      Employee.countDocuments({
        ...empScopeMatch,
        joiningDate: { $gte: range.startDate, $lte: range.endDate },
      }),
      Employee.countDocuments({
        ...empScopeMatch,
        joiningDate: { $gte: range.prevStartDate, $lte: range.prevEndDate },
      }),
      Employee.countDocuments({
        ...empScopeMatch,
        employmentStatus: { $in: ['inactive', 'terminated'] },
        updatedAt: { $gte: range.startDate, $lte: range.endDate },
      }),
      Employee.countDocuments({
        ...empScopeMatch,
        employmentStatus: { $in: ['inactive', 'terminated'] },
        updatedAt: { $gte: range.prevStartDate, $lte: range.prevEndDate },
      }),
      Department.countDocuments({ isActive: true }),
      Employee.aggregate([
        { $match: { ...empScopeMatch, employmentStatus: 'active' } },
        { $group: { _id: '$departmentId', count: { $sum: 1 } } },
        {
          $lookup: {
            from: 'departments',
            localField: '_id',
            foreignField: '_id',
            as: 'dept',
          },
        },
        { $unwind: { path: '$dept', preserveNullAndEmptyArrays: true } },
        {
          $project: {
            departmentId: { $toString: '$_id' },
            department: { $ifNull: ['$dept.name', 'Unassigned'] },
            count: 1,
          },
        },
        { $sort: { count: -1 } },
      ]),
      Task.aggregate([
        { $match: taskProjectFilter },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      Task.countDocuments({
        ...taskProjectFilter,
        status: { $ne: 'completed' },
        dueDate: { $lt: now },
      }),
      TimeEntry.aggregate([
        {
          $match: {
            ...empRefMatch,
            ...(Object.keys(projectMatch).length > 0 ? { projectId: { $in: projectIds } } : {}),
            dateKey: { $gte: range.startKey, $lte: range.endKey },
          },
        },
        {
          $group: {
            _id: '$projectId',
            actualMinutes: { $sum: '$durationMinutes' },
            billableMinutes: { $sum: { $cond: ['$billable', '$durationMinutes', 0] } },
          },
        },
      ]),
      Task.aggregate([
        { $match: taskProjectFilter },
        {
          $group: {
            _id: '$projectId',
            todo: { $sum: { $cond: [{ $eq: ['$status', 'todo'] }, 1, 0] } },
            in_progress: { $sum: { $cond: [{ $eq: ['$status', 'in_progress'] }, 1, 0] } },
            in_review: { $sum: { $cond: [{ $eq: ['$status', 'in_review'] }, 1, 0] } },
            completed: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } },
          },
        },
        { $limit: 8 },
      ]),
      Task.aggregate([
        {
          $match: {
            ...taskProjectFilter,
            status: { $ne: 'completed' },
            dueDate: { $lt: now },
          },
        },
        { $group: { _id: '$projectId', overdueCount: { $sum: 1 } } },
        { $sort: { overdueCount: -1 } },
        { $limit: 6 },
      ]),
      ProjectAssignment.aggregate([
        {
          $match: {
            status: 'active',
            ...empRefMatch,
            ...(Object.keys(projectMatch).length > 0 ? { projectId: { $in: projectIds } } : {}),
          },
        },
        {
          $group: {
            _id: null,
            allocatedHours: { $sum: { $ifNull: ['$estimatedWorkingHours', 0] } },
            avgAllocationPct: { $avg: '$allocationPercentage' },
            activeAssignments: { $sum: 1 },
          },
        },
      ]),
      TimeEntry.aggregate([
        {
          $match: {
            ...empRefMatch,
            ...(Object.keys(projectMatch).length > 0 ? { projectId: { $in: projectIds } } : {}),
            dateKey: { $gte: range.startKey, $lte: range.endKey },
          },
        },
        {
          $group: {
            _id: null,
            totalMinutes: { $sum: '$durationMinutes' },
            billableMinutes: { $sum: { $cond: ['$billable', '$durationMinutes', 0] } },
            approvedMinutes: {
              $sum: { $cond: [{ $eq: ['$approvalStatus', 'approved'] }, '$durationMinutes', 0] },
            },
          },
        },
      ]),
      TimeEntry.aggregate([
        {
          $match: {
            ...empRefMatch,
            ...(Object.keys(projectMatch).length > 0 ? { projectId: { $in: projectIds } } : {}),
            dateKey: { $gte: range.prevStartKey, $lte: range.prevEndKey },
          },
        },
        { $group: { _id: null, totalMinutes: { $sum: '$durationMinutes' } } },
      ]),
      TimeEntry.aggregate([
        {
          $match: {
            ...empRefMatch,
            ...(Object.keys(projectMatch).length > 0 ? { projectId: { $in: projectIds } } : {}),
            dateKey: { $gte: addDaysKey(todayKey, -27), $lte: todayKey },
          },
        },
        {
          $group: {
            _id: '$dateKey',
            hours: { $sum: { $divide: ['$durationMinutes', 60] } },
            billableHours: {
              $sum: { $cond: ['$billable', { $divide: ['$durationMinutes', 60] }, 0] },
            },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      Attendance.aggregate([
        {
          $match: {
            ...empRefMatch,
            dateKey: { $gte: range.startKey, $lte: range.endKey },
          },
        },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      Attendance.aggregate([
        { $match: { ...empRefMatch, dateKey: todayKey } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      Attendance.countDocuments({
        ...empRefMatch,
        dateKey: { $gte: range.startKey, $lte: range.endKey },
        checkInAt: { $ne: null },
        checkOutAt: null,
      }),
      Attendance.aggregate([
        {
          $match: {
            ...empRefMatch,
            dateKey: { $gte: addDaysKey(todayKey, -29), $lte: todayKey },
          },
        },
        {
          $group: {
            _id: {
              weekday: { $dayOfWeek: '$checkInAt' },
              status: '$status',
            },
            count: { $sum: 1 },
          },
        },
      ]),
      LeaveRequest.countDocuments({ ...empRefMatch, status: 'pending' }),
      Timesheet.countDocuments({ ...empRefMatch, status: { $in: ['submitted', 'resubmitted'] } }),
      Reimbursement.countDocuments({
        ...empRefMatch,
        status: { $in: ['submitted', 'under_review'] },
      }),
      TimeEntry.countDocuments({ ...empRefMatch, approvalStatus: 'pending' }),
      Ticket.aggregate([
        {
          $match: {
            status: { $in: OPEN_TICKET_STATUSES },
            ...(Object.keys(projectMatch).length > 0 ? { projectId: { $in: projectIds } } : {}),
          },
        },
        { $group: { _id: '$priority', count: { $sum: 1 } } },
      ]),
      Ticket.countDocuments({
        status: { $in: OPEN_TICKET_STATUSES },
        ...(Object.keys(projectMatch).length > 0 ? { projectId: { $in: projectIds } } : {}),
        $or: [{ slaDueAt: { $lt: now } }, { dueDate: { $lt: now } }],
      }),
      Ticket.aggregate([
        {
          $match: {
            createdAt: { $gte: toUtcStartOfDay(addDaysKey(todayKey, -29)) },
            ...(Object.keys(projectMatch).length > 0 ? { projectId: { $in: projectIds } } : {}),
          },
        },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
            created: { $sum: 1 },
            resolved: {
              $sum: { $cond: [{ $in: ['$status', ['resolved', 'closed']] }, 1, 0] },
            },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      Reimbursement.aggregate([
        {
          $match: {
            ...empRefMatch,
            expenseDate: { $gte: range.startDate, $lte: range.endDate },
          },
        },
        {
          $group: {
            _id: '$category',
            amount: { $sum: '$amount' },
            count: { $sum: 1 },
          },
        },
        { $sort: { amount: -1 } },
      ]),
      Reimbursement.aggregate([
        { $match: empRefMatch },
        {
          $group: {
            _id: '$status',
            amount: { $sum: '$amount' },
            count: { $sum: 1 },
          },
        },
      ]),
      Reimbursement.aggregate([
        {
          $match: {
            ...empRefMatch,
            expenseDate: { $gte: toUtcStartOfDay(addDaysKey(todayKey, -180)) },
          },
        },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m', date: '$expenseDate' } },
            totalAmount: { $sum: '$amount' },
            paidAmount: {
              $sum: { $cond: [{ $eq: ['$paymentStatus', 'paid'] }, '$amount', 0] },
            },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      Meeting.find({ status: 'scheduled', startTime: { $gte: now } })
        .select('title meetingType startTime endTime locationOrLink')
        .sort({ startTime: 1 })
        .limit(5)
        .lean(),
      ProjectMilestone.find({
        status: { $ne: 'completed' },
        ...(Object.keys(projectMatch).length > 0 ? { projectId: { $in: projectIds } } : {}),
      })
        .populate('projectId', 'name code')
        .select('title dueDate status projectId')
        .sort({ dueDate: 1 })
        .limit(6)
        .lean(),
      AuditLog.find({})
        .populate('actorUserId', 'firstName lastName email')
        .sort({ createdAt: -1 })
        .limit(8)
        .lean(),
    ]);

    const empMap = new Map(employeeStatusAgg.map((e) => [e._id as string, e.count as number]));
    const activeEmployees = empMap.get('active') ?? 0;
    const onLeaveEmployees = empMap.get('on_leave') ?? 0;
    const inactiveEmployees = (empMap.get('inactive') ?? 0) + (empMap.get('terminated') ?? 0);
    const totalEmployees = Array.from(empMap.values()).reduce((a, b) => a + b, 0);
    const openingStrength = Math.max(0, totalEmployees - joinersCount + exitsCount);

    const projectStatusCounts = new Map<string, number>();
    let delayedProjects = 0;
    let progressSum = 0;
    for (const p of matchingProjects) {
      projectStatusCounts.set(p.status, (projectStatusCounts.get(p.status) ?? 0) + 1);
      progressSum += p.progress ?? 0;
      if (['planning', 'not_started', 'active'].includes(p.status) && p.endDate && p.endDate < now) {
        delayedProjects += 1;
      }
    }
    const avgProjectCompletion =
      matchingProjects.length > 0 ? Math.round((progressSum / matchingProjects.length) * 10) / 10 : 0;

    const projectNameMap = new Map(
      matchingProjects.map((p) => [String(p._id), { name: p.name, code: p.code, estimatedHours: p.estimatedHours ?? 0 }])
    );
    const projectHoursMap = new Map(
      projectHoursAgg.map((h) => [String(h._id), { actualHours: Math.round((h.actualMinutes / 60) * 10) / 10 }])
    );

    const estimatedVsActualProjects = matchingProjects
      .slice(0, 8)
      .map((p) => ({
        projectId: String(p._id),
        code: p.code,
        name: p.name,
        estimatedHours: p.estimatedHours ?? 0,
        actualHours: projectHoursMap.get(String(p._id))?.actualHours ?? 0,
        progress: p.progress ?? 0,
        status: p.status,
      }));

    const taskMap = new Map(taskStatusAgg.map((t) => [t._id as string, t.count as number]));
    const totalTasks = Array.from(taskMap.values()).reduce((a, b) => a + b, 0);

    const attPeriodMap = new Map(attendancePeriodAgg.map((a) => [a._id as string, a.count as number]));
    const attTotal = Array.from(attPeriodMap.values()).reduce((a, b) => a + b, 0);
    const attPresent = (attPeriodMap.get('present') ?? 0) + (attPeriodMap.get('late') ?? 0);
    const attHalf = attPeriodMap.get('half_day') ?? 0;
    const attendanceRate =
      attTotal > 0 ? Math.round(((attPresent + attHalf * 0.5) / attTotal) * 1000) / 10 : 0;

    const timeTotals = timeSummaryAgg[0] ?? { totalMinutes: 0, billableMinutes: 0, approvedMinutes: 0 };
    const prevTimeTotals = prevTimeSummaryAgg[0] ?? { totalMinutes: 0 };
    const actualTrackedHours = Math.round((timeTotals.totalMinutes / 60) * 10) / 10;
    const prevTrackedHours = Math.round((prevTimeTotals.totalMinutes / 60) * 10) / 10;
    const billableHours = Math.round((timeTotals.billableMinutes / 60) * 10) / 10;
    const nonBillableHours = Math.max(0, Math.round((actualTrackedHours - billableHours) * 10) / 10);
    const availableHours = activeEmployees * range.workingDays * 8;
    const allocatedHours = Math.round((assignmentStatsAgg[0]?.allocatedHours ?? 0) * 10) / 10;
    const utilizationPct =
      availableHours > 0 ? Math.round((actualTrackedHours / availableHours) * 1000) / 10 : 0;

    const openTickets = openTicketsAgg.reduce((sum, t) => sum + (t.count as number), 0);
    const totalPendingApprovals =
      pendingLeaves + pendingTimesheets + pendingReimbursements + pendingTimeEntries;

    const reimbursementStatusMap = new Map(
      reimbursementStatusAgg.map((r) => [r._id as string, { count: r.count as number, amount: r.amount as number }])
    );

    const alerts: DashboardAlertItem[] = [];
    if (delayedProjects > 0) {
      alerts.push({
        id: 'delayed-projects',
        title: 'Delayed Projects Behind Schedule',
        count: delayedProjects,
        priority: 'high',
        module: 'Projects',
        description: `${delayedProjects} active project(s) have passed their planned end date.`,
        actionPath: '/projects',
      });
    }
    if (overdueTasksCount > 0) {
      alerts.push({
        id: 'overdue-tasks',
        title: 'Overdue Tasks Requiring Action',
        count: overdueTasksCount,
        priority: 'high',
        module: 'Tasks',
        description: `${overdueTasksCount} incomplete task(s) are past their due date.`,
        actionPath: '/tasks',
      });
    }
    if (overdueTicketsCount > 0) {
      alerts.push({
        id: 'overdue-tickets',
        title: 'Tickets Exceeding SLA / Due Date',
        count: overdueTicketsCount,
        priority: 'high',
        module: 'Tickets',
        description: `${overdueTicketsCount} open ticket(s) have breached SLA or due date.`,
        actionPath: '/tickets',
      });
    }
    if (missingCheckoutsCount > 0) {
      alerts.push({
        id: 'missing-checkouts',
        title: 'Missing Attendance Check-outs',
        count: missingCheckoutsCount,
        priority: 'medium',
        module: 'Attendance',
        description: `${missingCheckoutsCount} attendance record(s) in range are missing check-out.`,
        actionPath: '/attendance',
      });
    }
    if (totalPendingApprovals > 0) {
      alerts.push({
        id: 'pending-approvals',
        title: 'Pending Management Approvals',
        count: totalPendingApprovals,
        priority: 'medium',
        module: 'Approvals',
        description: `${pendingLeaves} leaves · ${pendingTimesheets} timesheets · ${pendingReimbursements} reimbursements`,
        actionPath: '/attendance',
      });
    }

    const weekdayLabels = ['', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const weekdayHeatmap = [2, 3, 4, 5, 6, 7].map((dow) => {
      const rows = weekdayAttendanceAgg.filter((r) => r._id.weekday === dow);
      const present = rows
        .filter((r) => ['present', 'late'].includes(r._id.status))
        .reduce((s, r) => s + (r.count as number), 0);
      const halfDay = rows
        .filter((r) => r._id.status === 'half_day')
        .reduce((s, r) => s + (r.count as number), 0);
      const absent = rows
        .filter((r) => r._id.status === 'absent')
        .reduce((s, r) => s + (r.count as number), 0);
      return { day: weekdayLabels[dow], present, halfDay, absent, total: present + halfDay + absent };
    });

    return {
      summary: {
        totalEmployees,
        activeEmployees,
        onLeaveEmployees,
        inactiveEmployees,
        joinersCount,
        joinersDeltaPct: pctDelta(joinersCount, prevJoinersCount),
        exitsCount,
        exitsDeltaPct: pctDelta(exitsCount, prevExitsCount),
        totalDepartments,
        totalProjects: matchingProjects.length,
        activeProjects: projectStatusCounts.get('active') ?? 0,
        completedProjects: projectStatusCounts.get('completed') ?? 0,
        onHoldProjects: projectStatusCounts.get('on_hold') ?? 0,
        delayedProjects,
        avgProjectCompletion,
        totalTasks,
        completedTasks: taskMap.get('completed') ?? 0,
        inProgressTasks: taskMap.get('in_progress') ?? 0,
        inReviewTasks: taskMap.get('in_review') ?? 0,
        overdueTasks: overdueTasksCount,
        blockedTasks: 0, // Task model does not include a separate 'blocked' status enum
        attendanceRate,
        missingCheckouts: missingCheckoutsCount,
        allocatedHours,
        availableHours,
        actualTrackedHours,
        trackedHoursDeltaPct: pctDelta(actualTrackedHours, prevTrackedHours),
        billableHours,
        nonBillableHours,
        utilizationPct,
        totalPendingApprovals,
        pendingLeaves,
        pendingTimesheets,
        pendingReimbursements,
        pendingTimeEntries,
        openTickets,
        overdueTickets: overdueTicketsCount,
        reimbursementPendingAmount:
          (reimbursementStatusMap.get('submitted')?.amount ?? 0) +
          (reimbursementStatusMap.get('under_review')?.amount ?? 0),
        reimbursementPaidAmount: reimbursementStatusMap.get('paid')?.amount ?? 0,
      },
      headcountWaterfall: [
        { step: 'Opening', value: openingStrength, type: 'total' },
        { step: 'New Joiners', value: joinersCount, type: 'positive' },
        { step: 'Exits', value: -exitsCount, type: 'negative' },
        { step: 'Closing', value: totalEmployees, type: 'total' },
      ],
      departmentDistribution: deptHeadcountAgg,
      projectStatusDistribution: Array.from(projectStatusCounts.entries()).map(([status, count]) => ({
        status,
        count,
      })),
      taskStatusDistribution: [
        { status: 'todo', label: 'To Do', count: taskMap.get('todo') ?? 0 },
        { status: 'in_progress', label: 'In Progress', count: taskMap.get('in_progress') ?? 0 },
        { status: 'in_review', label: 'In Review', count: taskMap.get('in_review') ?? 0 },
        { status: 'completed', label: 'Completed', count: taskMap.get('completed') ?? 0 },
      ],
      estimatedVsActualProjects,
      taskStatusByProject: taskByProjectAgg.map((row) => ({
        projectId: String(row._id),
        code: projectNameMap.get(String(row._id))?.code ?? 'PRJ',
        name: projectNameMap.get(String(row._id))?.name ?? 'Project',
        todo: row.todo,
        in_progress: row.in_progress,
        in_review: row.in_review,
        completed: row.completed,
      })),
      overdueTasksByProject: overdueByProjectAgg.map((row) => ({
        projectId: String(row._id),
        code: projectNameMap.get(String(row._id))?.code ?? 'PRJ',
        name: projectNameMap.get(String(row._id))?.name ?? 'Project',
        overdueCount: row.overdueCount as number,
      })),
      billableBreakdown: [
        { type: 'Billable', hours: billableHours },
        { type: 'Non-Billable', hours: nonBillableHours },
      ],
      weeklyHoursTrend: weeklyHoursTrend.map((d) => ({
        date: d._id,
        hours: Math.round(d.hours * 10) / 10,
        billableHours: Math.round(d.billableHours * 10) / 10,
      })),
      todayAttendance: todayAttendanceAgg.map((a) => ({ status: a._id, count: a.count })),
      weekdayHeatmap,
      pendingApprovalsBreakdown: [
        { module: 'Leave Requests', count: pendingLeaves, path: '/attendance' },
        { module: 'Timesheets', count: pendingTimesheets, path: '/timesheets' },
        { module: 'Reimbursements', count: pendingReimbursements, path: '/reimbursements' },
        { module: 'Time Entries', count: pendingTimeEntries, path: '/time-tracking' },
      ],
      ticketTrend: ticketTrendAgg.map((t) => ({
        date: t._id,
        created: t.created,
        resolved: t.resolved,
      })),
      reimbursementsByCategory: reimbursementCatAgg.map((r) => ({
        category: r._id,
        amount: Math.round(r.amount * 100) / 100,
        count: r.count,
      })),
      reimbursementMonthlyTrend: reimbursementMonthlyAgg.map((r) => ({
        month: r._id,
        totalAmount: Math.round(r.totalAmount * 100) / 100,
        paidAmount: Math.round(r.paidAmount * 100) / 100,
      })),
      upcomingMeetings,
      upcomingMilestones,
      alerts,
      recentActivities: recentActivities.map((log) => ({
        _id: log._id,
        action: log.action,
        entityType: log.entityType,
        createdAt: log.createdAt,
        actor: log.actorUserId,
      })),
    };
  }

  private async getHrDashboard(
    todayKey: string,
    range: ResolvedDateRange,
    query: DashboardFilterQuery
  ) {
    const now = new Date();
    const scopedEmpIds = await this.buildScopedEmployeeIds(query);
    const empScopeMatch = scopedEmpIds ? { _id: { $in: scopedEmpIds } } : {};
    const empRefMatch = scopedEmpIds ? { employeeId: { $in: scopedEmpIds } } : {};

    const [
      employeeStatusAgg,
      joinersCount,
      prevJoinersCount,
      exitsCount,
      prevExitsCount,
      departmentDistribution,
      todayAttendanceAgg,
      onLeaveTodayCount,
      missingCheckoutsToday,
      periodAttendanceAgg,
      monthlyAttendanceTrend,
      deptAttendanceAgg,
      weekdayAttendanceAgg,
      leaveStatusAgg,
      leaveByTypeAgg,
      leaveBalanceSummaryAgg,
      upcomingHolidays,
      celebrations,
      joinExitMonthlyAgg,
    ] = await Promise.all([
      Employee.aggregate([
        { $match: empScopeMatch },
        { $group: { _id: '$employmentStatus', count: { $sum: 1 } } },
      ]),
      Employee.countDocuments({
        ...empScopeMatch,
        joiningDate: { $gte: range.startDate, $lte: range.endDate },
      }),
      Employee.countDocuments({
        ...empScopeMatch,
        joiningDate: { $gte: range.prevStartDate, $lte: range.prevEndDate },
      }),
      Employee.countDocuments({
        ...empScopeMatch,
        employmentStatus: { $in: ['inactive', 'terminated'] },
        updatedAt: { $gte: range.startDate, $lte: range.endDate },
      }),
      Employee.countDocuments({
        ...empScopeMatch,
        employmentStatus: { $in: ['inactive', 'terminated'] },
        updatedAt: { $gte: range.prevStartDate, $lte: range.prevEndDate },
      }),
      Employee.aggregate([
        { $match: { ...empScopeMatch, employmentStatus: 'active' } },
        { $group: { _id: '$departmentId', count: { $sum: 1 } } },
        {
          $lookup: {
            from: 'departments',
            localField: '_id',
            foreignField: '_id',
            as: 'dept',
          },
        },
        { $unwind: { path: '$dept', preserveNullAndEmptyArrays: true } },
        {
          $project: {
            departmentId: { $toString: '$_id' },
            department: { $ifNull: ['$dept.name', 'Unassigned'] },
            count: 1,
          },
        },
        { $sort: { count: -1 } },
      ]),
      Attendance.aggregate([
        { $match: { ...empRefMatch, dateKey: todayKey } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      LeaveRequest.countDocuments({
        ...empRefMatch,
        status: 'approved',
        startDate: { $lte: toUtcEndOfDay(todayKey) },
        endDate: { $gte: toUtcStartOfDay(todayKey) },
      }),
      Attendance.countDocuments({
        ...empRefMatch,
        dateKey: todayKey,
        checkInAt: { $ne: null },
        checkOutAt: null,
      }),
      Attendance.aggregate([
        {
          $match: {
            ...empRefMatch,
            dateKey: { $gte: range.startKey, $lte: range.endKey },
          },
        },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      Attendance.aggregate([
        {
          $match: {
            ...empRefMatch,
            dateKey: { $gte: addDaysKey(todayKey, -180), $lte: todayKey },
          },
        },
        {
          $group: {
            _id: { $substrBytes: ['$dateKey', 0, 7] },
            present: { $sum: { $cond: [{ $eq: ['$status', 'present'] }, 1, 0] } },
            late: { $sum: { $cond: [{ $eq: ['$status', 'late'] }, 1, 0] } },
            halfDay: { $sum: { $cond: [{ $eq: ['$status', 'half_day'] }, 1, 0] } },
            absent: { $sum: { $cond: [{ $eq: ['$status', 'absent'] }, 1, 0] } },
            total: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
        { $limit: 6 },
      ]),
      Attendance.aggregate([
        {
          $match: {
            ...empRefMatch,
            dateKey: { $gte: range.startKey, $lte: range.endKey },
          },
        },
        {
          $lookup: {
            from: 'employees',
            localField: 'employeeId',
            foreignField: '_id',
            as: 'emp',
          },
        },
        { $unwind: { path: '$emp', preserveNullAndEmptyArrays: true } },
        {
          $group: {
            _id: '$emp.departmentId',
            present: { $sum: { $cond: [{ $eq: ['$status', 'present'] }, 1, 0] } },
            late: { $sum: { $cond: [{ $eq: ['$status', 'late'] }, 1, 0] } },
            halfDay: { $sum: { $cond: [{ $eq: ['$status', 'half_day'] }, 1, 0] } },
            absent: { $sum: { $cond: [{ $eq: ['$status', 'absent'] }, 1, 0] } },
            total: { $sum: 1 },
          },
        },
        {
          $lookup: {
            from: 'departments',
            localField: '_id',
            foreignField: '_id',
            as: 'dept',
          },
        },
        { $unwind: { path: '$dept', preserveNullAndEmptyArrays: true } },
        {
          $project: {
            department: { $ifNull: ['$dept.name', 'Unassigned'] },
            present: 1,
            late: 1,
            halfDay: 1,
            absent: 1,
            total: 1,
          },
        },
      ]),
      Attendance.aggregate([
        {
          $match: {
            ...empRefMatch,
            dateKey: { $gte: addDaysKey(todayKey, -29), $lte: todayKey },
          },
        },
        {
          $group: {
            _id: {
              weekday: { $dayOfWeek: '$checkInAt' },
              status: '$status',
            },
            count: { $sum: 1 },
          },
        },
      ]),
      LeaveRequest.aggregate([
        { $match: empRefMatch },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      LeaveRequest.aggregate([
        {
          $match: {
            ...empRefMatch,
            startDate: { $lte: range.endDate },
            endDate: { $gte: range.startDate },
          },
        },
        { $group: { _id: '$leaveTypeId', count: { $sum: 1 }, days: { $sum: '$totalDays' } } },
        {
          $lookup: {
            from: 'leave_types',
            localField: '_id',
            foreignField: '_id',
            as: 'lt',
          },
        },
        { $unwind: { path: '$lt', preserveNullAndEmptyArrays: true } },
        {
          $project: {
            leaveType: { $ifNull: ['$lt.name', 'Other'] },
            count: 1,
            days: 1,
          },
        },
      ]),
      EmployeeLeaveBalance.aggregate([
        { $match: { ...empRefMatch, year: now.getUTCFullYear() } },
        {
          $group: {
            _id: '$leaveTypeId',
            allocated: { $sum: '$allocatedDays' },
            used: { $sum: '$usedDays' },
            pending: { $sum: '$pendingDays' },
          },
        },
        {
          $lookup: {
            from: 'leave_types',
            localField: '_id',
            foreignField: '_id',
            as: 'lt',
          },
        },
        { $unwind: { path: '$lt', preserveNullAndEmptyArrays: true } },
        {
          $project: {
            leaveType: { $ifNull: ['$lt.name', 'Leave'] },
            allocated: 1,
            used: 1,
            pending: 1,
          },
        },
      ]),
      Holiday.find({ status: 'active', dateKey: { $gte: todayKey } })
        .select('name dateKey type isOptional')
        .sort({ dateKey: 1 })
        .limit(6)
        .lean(),
      celebrationsService.getCelebrations({ upcomingDays: 30 }),
      Employee.aggregate([
        {
          $match: {
            ...empScopeMatch,
            joiningDate: { $gte: toUtcStartOfDay(addDaysKey(todayKey, -180)) },
          },
        },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m', date: '$joiningDate' } },
            joiners: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
    ]);

    const empMap = new Map(employeeStatusAgg.map((e) => [e._id as string, e.count as number]));
    const activeEmployees = empMap.get('active') ?? 0;
    const onLeaveEmployees = empMap.get('on_leave') ?? 0;
    const inactiveEmployees = (empMap.get('inactive') ?? 0) + (empMap.get('terminated') ?? 0);
    const totalEmployees = Array.from(empMap.values()).reduce((a, b) => a + b, 0);
    const openingStrength = Math.max(0, totalEmployees - joinersCount + exitsCount);

    const todayMap = new Map(todayAttendanceAgg.map((a) => [a._id as string, a.count as number]));
    const todayPresent = (todayMap.get('present') ?? 0) + (todayMap.get('late') ?? 0);
    const todayLate = todayMap.get('late') ?? 0;
    const todayHalfDay = todayMap.get('half_day') ?? 0;
    const todayAbsent = todayMap.get('absent') ?? 0;
    const eligibleToday = Math.max(0, activeEmployees - onLeaveTodayCount);
    const todayAttendancePct =
      eligibleToday > 0
        ? Math.round(((todayPresent + todayHalfDay * 0.5) / eligibleToday) * 1000) / 10
        : 0;

    const periodMap = new Map(periodAttendanceAgg.map((a) => [a._id as string, a.count as number]));
    const periodTotal = Array.from(periodMap.values()).reduce((a, b) => a + b, 0);
    const periodAttPct =
      periodTotal > 0
        ? Math.round(
            (((periodMap.get('present') ?? 0) +
              (periodMap.get('late') ?? 0) +
              (periodMap.get('half_day') ?? 0) * 0.5) /
              periodTotal) *
              1000
          ) / 10
        : 0;

    const leaveMap = new Map(leaveStatusAgg.map((l) => [l._id as string, l.count as number]));
    const pendingLeaves = leaveMap.get('pending') ?? 0;

    const weekdayLabels = ['', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const weekdayHeatmap = [2, 3, 4, 5, 6, 7].map((dow) => {
      const rows = weekdayAttendanceAgg.filter((r) => r._id.weekday === dow);
      const present = rows
        .filter((r) => ['present', 'late'].includes(r._id.status))
        .reduce((s, r) => s + (r.count as number), 0);
      const halfDay = rows
        .filter((r) => r._id.status === 'half_day')
        .reduce((s, r) => s + (r.count as number), 0);
      const absent = rows
        .filter((r) => r._id.status === 'absent')
        .reduce((s, r) => s + (r.count as number), 0);
      return { day: weekdayLabels[dow], present, halfDay, absent, total: present + halfDay + absent };
    });

    const alerts: DashboardAlertItem[] = [];
    if (pendingLeaves > 0) {
      alerts.push({
        id: 'hr-pending-leaves',
        title: 'Leave Requests Pending Approval',
        count: pendingLeaves,
        priority: 'high',
        module: 'Leave',
        description: `${pendingLeaves} employee leave request(s) await HR/manager decision.`,
        actionPath: '/attendance',
      });
    }
    if (missingCheckoutsToday > 0) {
      alerts.push({
        id: 'hr-missing-checkouts',
        title: "Today's Missing Check-outs",
        count: missingCheckoutsToday,
        priority: 'medium',
        module: 'Attendance',
        description: `${missingCheckoutsToday} checked-in employee(s) have not checked out yet.`,
        actionPath: '/attendance',
      });
    }
    if (todayLate > 0) {
      alerts.push({
        id: 'hr-late-arrivals',
        title: 'Late Arrivals Today',
        count: todayLate,
        priority: 'info',
        module: 'Attendance',
        description: `${todayLate} employee(s) checked in late today.`,
        actionPath: '/attendance',
      });
    }

    return {
      summary: {
        totalEmployees,
        activeEmployees,
        inactiveEmployees,
        onLeaveEmployees,
        joinersCount,
        joinersDeltaPct: pctDelta(joinersCount, prevJoinersCount),
        exitsCount,
        exitsDeltaPct: pctDelta(exitsCount, prevExitsCount),
        todayAttendanceCount: todayPresent + todayHalfDay,
        todayAttendancePct,
        periodAttendancePct: periodAttPct,
        todayAbsent,
        onLeaveTodayCount,
        todayLate,
        todayHalfDay,
        missingCheckoutsToday,
        pendingLeaveRequests: pendingLeaves,
        approvedLeaveRequests: leaveMap.get('approved') ?? 0,
        rejectedLeaveRequests: leaveMap.get('rejected') ?? 0,
      },
      headcountWaterfall: [
        { step: 'Opening', value: openingStrength, type: 'total' },
        { step: 'New Joiners', value: joinersCount, type: 'positive' },
        { step: 'Exits', value: -exitsCount, type: 'negative' },
        { step: 'Closing', value: totalEmployees, type: 'total' },
      ],
      departmentDistribution,
      departmentAttendance: deptAttendanceAgg.map((d) => ({
        department: d.department,
        present: d.present,
        late: d.late,
        halfDay: d.halfDay,
        absent: d.absent,
        attendancePct:
          d.total > 0 ? Math.round(((d.present + d.late + d.halfDay * 0.5) / d.total) * 1000) / 10 : 0,
      })),
      monthlyAttendanceTrend: monthlyAttendanceTrend.map((m) => ({
        month: m._id,
        present: m.present,
        late: m.late,
        halfDay: m.halfDay,
        absent: m.absent,
        total: m.total,
      })),
      weekdayHeatmap,
      leaveBreakdown: leaveStatusAgg.map((l) => ({ status: l._id, count: l.count })),
      leaveByType: leaveByTypeAgg,
      leaveBalancesOverview: leaveBalanceSummaryAgg,
      joinExitMonthlyTrend: joinExitMonthlyAgg.map((j) => ({ month: j._id, joiners: j.joiners })),
      upcomingHolidays,
      upcomingBirthdays: [
        ...celebrations.todaysBirthdays,
        ...celebrations.upcomingBirthdays,
      ].slice(0, 6),
      upcomingAnniversaries: [
        ...celebrations.todaysAnniversaries,
        ...celebrations.upcomingAnniversaries,
      ].slice(0, 6),
      alerts,
    };
  }

  private async getProjectManagerDashboard(
    todayKey: string,
    range: ResolvedDateRange,
    query: DashboardFilterQuery,
    employeeId?: string
  ) {
    const now = new Date();
    const empObj = toObjectId(employeeId);
    const projectFilter: Record<string, unknown> = { ...this.buildProjectMatch(query) };
    if (empObj) {
      projectFilter.$or = [
        { managerId: empObj },
        { teamLeaderId: empObj },
        { memberIds: empObj },
      ];
    }

    const projects = await Project.find(projectFilter)
      .select('name code status progress estimatedHours endDate managerId')
      .sort({ updatedAt: -1 })
      .lean();
    const projectIds = projects.map((p) => p._id as Types.ObjectId);

    const [
      taskAgg,
      overdueTasks,
      taskByProjectAgg,
      workloadAgg,
      projectHoursAgg,
      pendingTimesheets,
      openTickets,
      upcomingMilestones,
      upcomingMeetings,
    ] = await Promise.all([
      Task.aggregate([
        { $match: { projectId: { $in: projectIds } } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      Task.countDocuments({
        projectId: { $in: projectIds },
        status: { $ne: 'completed' },
        dueDate: { $lt: now },
      }),
      Task.aggregate([
        { $match: { projectId: { $in: projectIds } } },
        {
          $group: {
            _id: '$projectId',
            todo: { $sum: { $cond: [{ $eq: ['$status', 'todo'] }, 1, 0] } },
            in_progress: { $sum: { $cond: [{ $eq: ['$status', 'in_progress'] }, 1, 0] } },
            in_review: { $sum: { $cond: [{ $eq: ['$status', 'in_review'] }, 1, 0] } },
            completed: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } },
          },
        },
        { $limit: 8 },
      ]),
      Task.aggregate([
        {
          $match: {
            projectId: { $in: projectIds },
            status: { $ne: 'completed' },
            assigneeId: { $ne: null },
          },
        },
        { $group: { _id: '$assigneeId', openTasks: { $sum: 1 } } },
        {
          $lookup: {
            from: 'employees',
            localField: '_id',
            foreignField: '_id',
            as: 'emp',
          },
        },
        { $unwind: { path: '$emp', preserveNullAndEmptyArrays: true } },
        {
          $project: {
            name: {
              $concat: [
                { $ifNull: ['$emp.firstName', 'Unassigned'] },
                ' ',
                { $ifNull: ['$emp.lastName', ''] },
              ],
            },
            openTasks: 1,
          },
        },
        { $limit: 8 },
      ]),
      TimeEntry.aggregate([
        {
          $match: {
            projectId: { $in: projectIds },
            dateKey: { $gte: range.startKey, $lte: range.endKey },
          },
        },
        {
          $group: {
            _id: '$projectId',
            actualMinutes: { $sum: '$durationMinutes' },
          },
        },
      ]),
      Timesheet.countDocuments({ status: { $in: ['submitted', 'resubmitted'] } }),
      Ticket.countDocuments({
        projectId: { $in: projectIds },
        status: { $in: OPEN_TICKET_STATUSES },
      }),
      ProjectMilestone.find({
        projectId: { $in: projectIds },
        status: { $ne: 'completed' },
      })
        .populate('projectId', 'name code')
        .select('title dueDate status projectId')
        .sort({ dueDate: 1 })
        .limit(6)
        .lean(),
      Meeting.find({
        status: 'scheduled',
        startTime: { $gte: now },
        ...(projectIds.length > 0 ? { projectId: { $in: projectIds } } : {}),
      })
        .select('title meetingType startTime endTime locationOrLink')
        .sort({ startTime: 1 })
        .limit(5)
        .lean(),
    ]);

    const taskMap = new Map(taskAgg.map((t) => [t._id as string, t.count as number]));
    const delayedProjects = projects.filter(
      (p) => ['planning', 'not_started', 'active'].includes(p.status) && p.endDate && p.endDate < now
    ).length;
    const avgCompletion =
      projects.length > 0
        ? Math.round(projects.reduce((s, p) => s + (p.progress ?? 0), 0) / projects.length)
        : 0;

    const projMap = new Map(projects.map((p) => [String(p._id), p]));
    const hoursMap = new Map(
      projectHoursAgg.map((h) => [String(h._id), Math.round((h.actualMinutes / 60) * 10) / 10])
    );

    return {
      summary: {
        assignedProjectsCount: projects.length,
        activeProjects: projects.filter((p) => p.status === 'active').length,
        delayedProjects,
        avgCompletionPercentage: avgCompletion,
        completedTasks: taskMap.get('completed') ?? 0,
        inProgressTasks: (taskMap.get('in_progress') ?? 0) + (taskMap.get('in_review') ?? 0),
        pendingTasks:
          (taskMap.get('todo') ?? 0) +
          (taskMap.get('in_progress') ?? 0) +
          (taskMap.get('in_review') ?? 0),
        overdueTasks,
        pendingTimesheets,
        openTickets,
      },
      projects: projects.slice(0, 8),
      estimatedVsActualProjects: projects.slice(0, 8).map((p) => ({
        projectId: String(p._id),
        code: p.code,
        name: p.name,
        estimatedHours: p.estimatedHours ?? 0,
        actualHours: hoursMap.get(String(p._id)) ?? 0,
        progress: p.progress ?? 0,
      })),
      taskStatusByProject: taskByProjectAgg.map((row) => ({
        code: projMap.get(String(row._id))?.code ?? 'PRJ',
        name: projMap.get(String(row._id))?.name ?? 'Project',
        todo: row.todo,
        in_progress: row.in_progress,
        in_review: row.in_review,
        completed: row.completed,
      })),
      teamWorkload: workloadAgg,
      upcomingMilestones,
      upcomingMeetings,
      todayKey,
    };
  }

  private async getTeamLeaderDashboard(
    todayKey: string,
    range: ResolvedDateRange,
    _query: DashboardFilterQuery,
    employeeId?: string
  ) {
    const now = new Date();
    const empObj = toObjectId(employeeId);
    const teamMembers = empObj
      ? await Employee.find({
          employmentStatus: 'active',
          $or: [{ reportingManagerId: empObj }, { _id: empObj }],
        })
          .select('firstName lastName designation')
          .lean()
      : [];
    const teamIds = teamMembers.map((m) => m._id as Types.ObjectId);

    const [
      todayAttAgg,
      missingCheckouts,
      taskAgg,
      overdueTasks,
      trackedMinutesAgg,
      pendingTimesheets,
      openTickets,
      upcomingDeadlines,
    ] = await Promise.all([
      Attendance.aggregate([
        { $match: { employeeId: { $in: teamIds }, dateKey: todayKey } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      Attendance.countDocuments({
        employeeId: { $in: teamIds },
        dateKey: todayKey,
        checkInAt: { $ne: null },
        checkOutAt: null,
      }),
      Task.aggregate([
        { $match: { assigneeId: { $in: teamIds } } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      Task.countDocuments({
        assigneeId: { $in: teamIds },
        status: { $ne: 'completed' },
        dueDate: { $lt: now },
      }),
      TimeEntry.aggregate([
        {
          $match: {
            employeeId: { $in: teamIds },
            dateKey: { $gte: range.startKey, $lte: range.endKey },
          },
        },
        { $group: { _id: null, totalMinutes: { $sum: '$durationMinutes' } } },
      ]),
      Timesheet.countDocuments({
        employeeId: { $in: teamIds },
        status: { $in: ['submitted', 'resubmitted'] },
      }),
      Ticket.countDocuments({
        assignedEmployeeId: { $in: teamIds },
        status: { $in: OPEN_TICKET_STATUSES },
      }),
      Task.find({
        assigneeId: { $in: teamIds },
        status: { $ne: 'completed' },
        dueDate: { $gte: now },
      })
        .populate('projectId', 'name code')
        .populate('assigneeId', 'firstName lastName')
        .select('title status priority dueDate projectId assigneeId')
        .sort({ dueDate: 1 })
        .limit(8)
        .lean(),
    ]);

    const taskMap = new Map(taskAgg.map((t) => [t._id as string, t.count as number]));
    const todayPresent = todayAttAgg
      .filter((a) => a._id !== 'absent')
      .reduce((s, a) => s + (a.count as number), 0);

    return {
      summary: {
        teamStrength: teamMembers.length,
        todayPresent,
        missingCheckouts,
        completedTasks: taskMap.get('completed') ?? 0,
        activeTasks:
          (taskMap.get('todo') ?? 0) +
          (taskMap.get('in_progress') ?? 0) +
          (taskMap.get('in_review') ?? 0),
        overdueTasks,
        trackedHours: Math.round(((trackedMinutesAgg[0]?.totalMinutes ?? 0) / 60) * 10) / 10,
        pendingTimesheets,
        openTickets,
      },
      todayAttendance: todayAttAgg.map((a) => ({ status: a._id, count: a.count })),
      taskStatusDistribution: [
        { status: 'todo', label: 'To Do', count: taskMap.get('todo') ?? 0 },
        { status: 'in_progress', label: 'In Progress', count: taskMap.get('in_progress') ?? 0 },
        { status: 'in_review', label: 'In Review', count: taskMap.get('in_review') ?? 0 },
        { status: 'completed', label: 'Completed', count: taskMap.get('completed') ?? 0 },
      ],
      upcomingDeadlines,
    };
  }

  private async getEmployeeDashboard(
    userId: string,
    employeeId: string | undefined,
    todayKey: string,
    range: ResolvedDateRange
  ) {
    const currentYear = new Date().getUTCFullYear();
    const now = new Date();
    const empObj = toObjectId(employeeId);

    const [
      assignedTasks,
      todayAttendance,
      leaveBalances,
      recentNotifications,
      activeTimer,
      periodTimeAgg,
      todayTimeAgg,
      latestTimesheet,
      upcomingMeetings,
      upcomingReminders,
      assignedProjectsCount,
    ] = await Promise.all([
      empObj
        ? Task.find({ assigneeId: empObj })
            .populate('projectId', 'name code')
            .select('title status priority dueDate projectId')
            .sort({ dueDate: 1 })
            .limit(8)
            .lean()
        : Promise.resolve([]),
      empObj
        ? Attendance.findOne({ employeeId: empObj, dateKey: todayKey }).lean()
        : Promise.resolve(null),
      empObj
        ? EmployeeLeaveBalance.find({ employeeId: empObj, year: currentYear })
            .populate('leaveTypeId', 'name code')
            .lean()
        : Promise.resolve([]),
      Notification.find({ recipientUserId: new Types.ObjectId(userId) })
        .sort({ createdAt: -1 })
        .limit(5)
        .lean(),
      empObj
        ? ActiveTimer.findOne({ employeeId: empObj })
            .populate('projectId', 'name code')
            .lean()
        : Promise.resolve(null),
      empObj
        ? TimeEntry.aggregate([
            {
              $match: {
                employeeId: empObj,
                dateKey: { $gte: range.startKey, $lte: range.endKey },
              },
            },
            { $group: { _id: null, totalMinutes: { $sum: '$durationMinutes' } } },
          ])
        : Promise.resolve([]),
      empObj
        ? TimeEntry.aggregate([
            { $match: { employeeId: empObj, dateKey: todayKey } },
            { $group: { _id: null, totalMinutes: { $sum: '$durationMinutes' } } },
          ])
        : Promise.resolve([]),
      empObj
        ? Timesheet.findOne({ employeeId: empObj })
            .sort({ periodEnd: -1 })
            .select('status periodStart periodEnd totalMinutes')
            .lean()
        : Promise.resolve(null),
      Meeting.find({
        status: 'scheduled',
        startTime: { $gte: now },
        'participants.userId': new Types.ObjectId(userId),
      })
        .select('title meetingType startTime locationOrLink')
        .sort({ startTime: 1 })
        .limit(5)
        .lean(),
      Reminder.find({
        targetUserId: new Types.ObjectId(userId),
        status: { $in: ['pending', 'snoozed'] },
      })
        .select('title remindAt status')
        .sort({ remindAt: 1 })
        .limit(5)
        .lean(),
      empObj
        ? Project.countDocuments({
            status: { $in: ['planning', 'not_started', 'active'] },
            $or: [{ managerId: empObj }, { teamLeaderId: empObj }, { memberIds: empObj }],
          })
        : Promise.resolve(0),
    ]);

    return {
      summary: {
        assignedTasksCount: assignedTasks.length,
        assignedProjectsCount,
        upcomingDeadlinesCount: assignedTasks.filter((t) => t.status !== 'completed' && t.dueDate).length,
        todayStatus: todayAttendance?.status ?? 'not_checked_in',
        unreadNotificationsCount: recentNotifications.filter((n) => !n.isRead).length,
        todayTrackedHours: Math.round(((todayTimeAgg[0]?.totalMinutes ?? 0) / 60) * 10) / 10,
        periodTrackedHours: Math.round(((periodTimeAgg[0]?.totalMinutes ?? 0) / 60) * 10) / 10,
        timesheetStatus: latestTimesheet?.status ?? 'none',
      },
      assignedTasks,
      todayAttendance,
      leaveBalances,
      recentNotifications,
      activeTimer,
      latestTimesheet,
      upcomingMeetings,
      upcomingReminders,
      upcomingEventsCount: await OrganizationalEvent.countDocuments({
        occurredAt: { $gte: toUtcStartOfDay(todayKey) },
      }),
    };
  }
}

export const dashboardService = new DashboardService();
