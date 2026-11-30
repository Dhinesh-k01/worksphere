import { Types } from 'mongoose';
import { env } from '../config/env.js';
import {
  Attendance,
  AuditLog,
  Department,
  Employee,
  EmployeeLeaveBalance,
  LeaveRequest,
  Notification,
  Project,
  Task,
} from '../models/index.js';
import { AuthenticatedUser } from '../types/auth.types.js';
import { cacheService } from './cache.service.js';

export type DashboardRoleView = 'super_admin' | 'hr' | 'project_manager' | 'employee';

const getTodayDateKey = (): string => {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: env.orgTimezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
};

const resolveDashboardView = (user: AuthenticatedUser): DashboardRoleView => {
  const perms = new Set(user.permissions);
  if (perms.has('roles.manage') || perms.has('settings.manage')) {
    return 'super_admin';
  }
  if (perms.has('employee.create') || perms.has('attendance.manage')) {
    return 'hr';
  }
  if (perms.has('project.create') || perms.has('task.assign')) {
    return 'project_manager';
  }
  return 'employee';
};

export class DashboardService {
  async getDashboard(user: AuthenticatedUser) {
    const view = resolveDashboardView(user);
    const todayKey = getTodayDateKey();

    if (view === 'super_admin') {
      const { value } = await cacheService.getOrSet(
        'ws:dashboard:super_admin',
        60,
        async () => ({ view, ...(await this.getSuperAdminDashboard(todayKey)) })
      );
      return value;
    }
    if (view === 'hr') {
      const { value } = await cacheService.getOrSet('ws:dashboard:hr', 60, async () => ({
        view,
        ...(await this.getHrDashboard(todayKey)),
      }));
      return value;
    }
    if (view === 'project_manager') {
      const scope = user.employeeId ?? user.userId;
      const { value } = await cacheService.getOrSet(
        `ws:dashboard:pm:${scope}`,
        60,
        async () => ({
          view,
          ...(await this.getProjectManagerDashboard(user.employeeId)),
        })
      );
      return value;
    }
    const { value } = await cacheService.getOrSet(
      `ws:dashboard:emp:${user.userId}`,
      60,
      async () => ({
        view,
        ...(await this.getEmployeeDashboard(user.userId, user.employeeId, todayKey)),
      })
    );
    return value;
  }

  private async getSuperAdminDashboard(todayKey: string) {
    const [
      employeeStatusAgg,
      totalDepartments,
      projectStatusAgg,
      taskStatusAgg,
      pendingLeaveRequests,
      todayAttendanceAgg,
      projectProgressList,
      recentActivities,
    ] = await Promise.all([
      Employee.aggregate([
        { $group: { _id: '$employmentStatus', count: { $sum: 1 } } },
      ]),
      Department.countDocuments({ isActive: true }),
      Project.aggregate([
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      Task.aggregate([
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      LeaveRequest.countDocuments({ status: 'pending' }),
      Attendance.aggregate([
        { $match: { dateKey: todayKey } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      Project.find({ status: { $in: ['planning', 'active', 'completed'] } })
        .select('name code progress status')
        .sort({ updatedAt: -1 })
        .limit(6)
        .lean(),
      AuditLog.find({})
        .populate('actorUserId', 'firstName lastName email')
        .sort({ createdAt: -1 })
        .limit(8)
        .lean(),
    ]);

    const empMap = new Map(employeeStatusAgg.map((e) => [e._id, e.count as number]));
    const activeEmployees = empMap.get('active') ?? 0;
    const inactiveEmployees =
      (empMap.get('inactive') ?? 0) + (empMap.get('terminated') ?? 0);
    const totalEmployees = Array.from(empMap.values()).reduce((a, b) => a + b, 0);

    const projMap = new Map(projectStatusAgg.map((p) => [p._id, p.count as number]));
    const taskMap = new Map(taskStatusAgg.map((t) => [t._id, t.count as number]));

    return {
      summary: {
        totalEmployees,
        activeEmployees,
        inactiveEmployees,
        totalDepartments,
        activeProjects: projMap.get('active') ?? 0,
        completedProjects: projMap.get('completed') ?? 0,
        pendingTasks:
          (taskMap.get('todo') ?? 0) +
          (taskMap.get('in_progress') ?? 0) +
          (taskMap.get('in_review') ?? 0),
        pendingLeaveRequests,
      },
      attendanceOverview: todayAttendanceAgg.map((a) => ({
        status: a._id,
        count: a.count,
      })),
      projectProgress: projectProgressList,
      recentActivities: recentActivities.map((log) => ({
        _id: log._id,
        action: log.action,
        entityType: log.entityType,
        createdAt: log.createdAt,
        actor: log.actorUserId,
      })),
    };
  }

  private async getHrDashboard(todayKey: string) {
    const [
      employeeStatusAgg,
      todayAttendanceAgg,
      leaveStatusAgg,
      monthlyAttendanceTrend,
      departmentDistribution,
    ] = await Promise.all([
      Employee.aggregate([
        { $group: { _id: '$employmentStatus', count: { $sum: 1 } } },
      ]),
      Attendance.aggregate([
        { $match: { dateKey: todayKey } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      LeaveRequest.aggregate([
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      Attendance.aggregate([
        {
          $group: {
            _id: { $substrBytes: ['$dateKey', 0, 7] },
            present: {
              $sum: { $cond: [{ $in: ['$status', ['present', 'late']] }, 1, 0] },
            },
            late: { $sum: { $cond: [{ $eq: ['$status', 'late'] }, 1, 0] } },
            total: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
        { $limit: 6 },
      ]),
      Employee.aggregate([
        { $match: { employmentStatus: 'active' } },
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
            department: { $ifNull: ['$dept.name', 'Unassigned'] },
            count: 1,
          },
        },
      ]),
    ]);

    const empMap = new Map(employeeStatusAgg.map((e) => [e._id, e.count as number]));
    const activeEmployees = empMap.get('active') ?? 0;
    const totalEmployees = Array.from(empMap.values()).reduce((a, b) => a + b, 0);
    const todayPresent = todayAttendanceAgg.reduce(
      (sum, item) => sum + (item._id !== 'absent' ? (item.count as number) : 0),
      0
    );
    const attendancePercentage =
      activeEmployees > 0 ? Math.round((todayPresent / activeEmployees) * 100) : 0;

    return {
      summary: {
        totalEmployees,
        activeEmployees,
        todayAttendanceCount: todayPresent,
        attendancePercentage,
        pendingLeaveRequests:
          leaveStatusAgg.find((l) => l._id === 'pending')?.count ?? 0,
      },
      leaveBreakdown: leaveStatusAgg.map((l) => ({
        status: l._id,
        count: l.count,
      })),
      monthlyAttendanceTrend: monthlyAttendanceTrend.map((m) => ({
        month: m._id,
        present: m.present,
        late: m.late,
        total: m.total,
      })),
      departmentDistribution,
    };
  }

  private async getProjectManagerDashboard(employeeId?: string) {
    const projectFilter = employeeId
      ? {
          $or: [
            { managerId: new Types.ObjectId(employeeId) },
            { memberIds: new Types.ObjectId(employeeId) },
          ],
        }
      : {};

    const projects = await Project.find(projectFilter)
      .select('name code status progress endDate')
      .sort({ updatedAt: -1 })
      .lean();

    const projectIds = projects.map((p) => p._id);
    const now = new Date();

    const [taskAgg, overdueTasks, workloadAgg] = await Promise.all([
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
    ]);

    const avgCompletion =
      projects.length > 0
        ? Math.round(
            projects.reduce((sum, p) => sum + (p.progress ?? 0), 0) / projects.length
          )
        : 0;

    const pendingTasks = taskAgg
      .filter((t) => t._id !== 'completed')
      .reduce((sum, t) => sum + (t.count as number), 0);

    return {
      summary: {
        assignedProjectsCount: projects.length,
        avgCompletionPercentage: avgCompletion,
        pendingTasks,
        overdueTasks,
      },
      projects: projects.slice(0, 6),
      teamWorkload: workloadAgg,
    };
  }

  private async getEmployeeDashboard(
    userId: string,
    employeeId: string | undefined,
    todayKey: string
  ) {
    const currentYear = new Date().getFullYear();

    const [
      assignedTasks,
      todayAttendance,
      leaveBalances,
      recentNotifications,
    ] = await Promise.all([
      employeeId
        ? Task.find({ assigneeId: new Types.ObjectId(employeeId) })
            .populate('projectId', 'name code')
            .select('title status priority dueDate projectId')
            .sort({ dueDate: 1 })
            .limit(8)
            .lean()
        : Promise.resolve([]),
      employeeId
        ? Attendance.findOne({
            employeeId: new Types.ObjectId(employeeId),
            dateKey: todayKey,
          }).lean()
        : Promise.resolve(null),
      employeeId
        ? EmployeeLeaveBalance.find({
            employeeId: new Types.ObjectId(employeeId),
            year: currentYear,
          })
            .populate('leaveTypeId', 'name code')
            .lean()
        : Promise.resolve([]),
      Notification.find({ recipientUserId: new Types.ObjectId(userId) })
        .sort({ createdAt: -1 })
        .limit(5)
        .lean(),
    ]);

    return {
      summary: {
        assignedTasksCount: assignedTasks.length,
        upcomingDeadlinesCount: assignedTasks.filter(
          (t) => t.status !== 'completed' && t.dueDate
        ).length,
        todayStatus: todayAttendance?.status ?? 'not_checked_in',
        unreadNotificationsCount: recentNotifications.filter((n) => !n.isRead).length,
      },
      assignedTasks,
      todayAttendance,
      leaveBalances,
      recentNotifications,
    };
  }
}

export const dashboardService = new DashboardService();
