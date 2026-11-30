import { ClientSession, Types } from 'mongoose';
import { env } from '../config/env.js';
import { PERMISSIONS } from '../config/permissions.js';
import {
  Attendance,
  AuditLog,
  Employee,
  EodReport,
  IEodRecipient,
  IEodReport,
  Permission,
  Project,
  Role,
  Task,
  TaskStatusHistory,
  User,
} from '../models/index.js';
import { AuthenticatedUser } from '../types/auth.types.js';
import { PaginationOptions } from '../types/pagination.types.js';
import { ApiError } from '../utils/ApiError.js';
import { getOrgDateKey, getOrgDayRangeUtc } from '../utils/orgTime.js';
import { escapeRegex } from '../utils/regex.js';
import { accessService, toIdString } from './access.service.js';
import { emailService } from './email.service.js';
import { notificationService } from './notification.service.js';
import { TASK_STATUS_LABELS } from './taskStatus.service.js';

export const MAX_EOD_ATTEMPTS = 5;
const MAX_TASK_REFS = 50;

export interface EodWorkUpdate {
  workCompleted?: string;
  currentProgress?: string;
  pendingWork?: string;
  blockers?: string;
  additionalComments?: string;
}

type LeanReport = IEodReport & { _id: Types.ObjectId };

interface TaskLean {
  _id: Types.ObjectId;
  title: string;
  status: keyof typeof TASK_STATUS_LABELS;
  priority?: string;
  dueDate?: Date;
  completedAt?: Date;
  createdAt: Date;
  projectId?: { _id: Types.ObjectId; name: string; code?: string } | null;
}

const toRef = (t: TaskLean) => ({
  taskId: t._id,
  title: t.title,
  projectId: t.projectId?._id,
  projectName: t.projectId?.name,
  status: t.status,
  priority: t.priority,
  dueDate: t.dueDate,
});

const formatMinutes = (m: number) => `${Math.floor(m / 60)}h ${m % 60}m`;

const RECIPIENT_ROLE_LABELS: Record<string, string> = {
  project_manager: 'Project Manager',
  team_leader: 'Team Leader',
  reporting_manager: 'Reporting Manager',
  director: 'Director',
  managing_director: 'Managing Director',
  leadership: 'Leadership',
};

export class EodService {
  /**
   * System-tracked task activity for an employee on an org-local date.
   * Nothing here is inferred as "work done": it only reports what the task
   * system recorded.
   */
  async buildActivity(employeeId: string, userId: string | undefined, dateKey: string) {
    const { start, end } = getOrgDayRangeUtc(dateKey);
    const emp = new Types.ObjectId(employeeId);

    const tasks = await Task.find({ assigneeId: emp })
      .populate({ path: 'projectId', select: 'name code' })
      .sort({ updatedAt: -1 })
      .limit(500)
      .lean<TaskLean[]>();
    const taskIds = tasks.map((t) => t._id);

    const historyFilter: Record<string, unknown> = {
      changedAt: { $gte: start, $lt: end },
      previousStatus: { $ne: null },
      $or: [{ taskId: { $in: taskIds } }, ...(userId ? [{ changedByUserId: new Types.ObjectId(userId) }] : [])],
    };
    const history = await TaskStatusHistory.find(historyFilter)
      .sort({ changedAt: 1 })
      .populate({ path: 'taskId', select: 'title projectId' })
      .populate({ path: 'changedByUserId', select: 'firstName lastName' })
      .limit(200)
      .lean();

    const inDay = (d?: Date) => Boolean(d && d >= start && d < end);
    const open = tasks.filter((t) => t.status !== 'completed');
    const completedToday = tasks.filter((t) => t.status === 'completed' && inDay(t.completedAt));
    const inProgress = tasks.filter((t) => t.status === 'in_progress');
    const inReview = tasks.filter((t) => t.status === 'in_review');
    const pending = tasks.filter((t) => t.status === 'todo');
    const overdue = open.filter((t) => t.dueDate && new Date(t.dueDate) < end);
    const assignedToday = tasks.filter((t) => inDay(t.createdAt));

    const movedToReviewIds = new Set(
      history.filter((h) => h.newStatus === 'in_review').map((h) => String((h.taskId as { _id?: unknown })?._id ?? h.taskId))
    );
    const movedToReview = tasks.filter((t) => movedToReviewIds.has(String(t._id)));

    const statusChanges = history.map((h) => {
      const task = h.taskId as unknown as { _id: Types.ObjectId; title?: string; projectId?: Types.ObjectId } | null;
      const by = h.changedByUserId as unknown as { firstName?: string; lastName?: string } | null;
      return {
        taskId: task?._id ?? (h.taskId as unknown as Types.ObjectId),
        taskTitle: task?.title ?? 'Task',
        projectId: task?.projectId ?? h.projectId,
        previousStatus: h.previousStatus,
        newStatus: h.newStatus,
        reason: h.reason,
        changedAt: h.changedAt,
        changedByName: by ? `${by.firstName ?? ''} ${by.lastName ?? ''}`.trim() : undefined,
      };
    });

    // Per-project summary across open tasks, tasks completed today and status changes.
    const summaryMap = new Map<string, {
      projectId: Types.ObjectId;
      projectName: string;
      projectCode?: string;
      assigned: number;
      completedToday: number;
      inProgress: number;
      inReview: number;
      pending: number;
      overdue: number;
      statusChanges: number;
    }>();
    const bump = (t: TaskLean, field: 'assigned' | 'completedToday' | 'inProgress' | 'inReview' | 'pending' | 'overdue') => {
      if (!t.projectId?._id) return;
      const key = String(t.projectId._id);
      if (!summaryMap.has(key)) {
        summaryMap.set(key, {
          projectId: t.projectId._id,
          projectName: t.projectId.name,
          projectCode: t.projectId.code,
          assigned: 0,
          completedToday: 0,
          inProgress: 0,
          inReview: 0,
          pending: 0,
          overdue: 0,
          statusChanges: 0,
        });
      }
      summaryMap.get(key)![field] += 1;
    };
    for (const t of [...open, ...completedToday]) bump(t, 'assigned');
    completedToday.forEach((t) => bump(t, 'completedToday'));
    inProgress.forEach((t) => bump(t, 'inProgress'));
    inReview.forEach((t) => bump(t, 'inReview'));
    pending.forEach((t) => bump(t, 'pending'));
    overdue.forEach((t) => bump(t, 'overdue'));
    for (const c of statusChanges) {
      const s = c.projectId ? summaryMap.get(String(c.projectId)) : undefined;
      if (s) s.statusChanges += 1;
    }

    const memberProjects = await Project.find(accessService.participantProjectFilter(employeeId), {
      _id: 1,
    }).lean();
    const projectIds = Array.from(
      new Set([
        ...Array.from(summaryMap.keys()),
        ...memberProjects.map((p) => String(p._id)),
      ])
    ).map((id) => new Types.ObjectId(id));

    const cap = <T>(arr: T[]) => arr.slice(0, MAX_TASK_REFS);
    return {
      taskActivity: {
        totalAssigned: open.length + completedToday.length,
        assignedToday: cap(assignedToday.map(toRef)),
        completedToday: cap(completedToday.map(toRef)),
        inProgress: cap(inProgress.map(toRef)),
        pending: cap(pending.map(toRef)),
        movedToReview: cap(movedToReview.map(toRef)),
        overdue: cap(overdue.map(toRef)),
        statusChanges: cap(statusChanges),
      },
      projectSummaries: Array.from(summaryMap.values()),
      projectIds,
    };
  }

  /**
   * Recipients come from the live hierarchy, never hard-coded addresses:
   *  - Project Manager and Team Leader of every project the employee works on,
   *  - the employee's reporting manager,
   *  - users whose role grants eod.receive_all (Director, Managing Director).
   * The same person holding several roles receives exactly one delivery.
   */
  async resolveRecipients(
    employee: { _id: unknown; reportingManagerId?: unknown },
    projectIds: Types.ObjectId[],
    excludeUserId?: string
  ) {
    const entries = new Map<string, { roles: Set<string>; projectIds: Set<string>; employeeId?: string }>();
    const add = (userId: string | undefined, role: string, projectId?: string, employeeId?: string) => {
      if (!userId || userId === excludeUserId) return;
      const entry = entries.get(userId) ?? { roles: new Set<string>(), projectIds: new Set<string>(), employeeId };
      entry.roles.add(role);
      if (projectId) entry.projectIds.add(projectId);
      if (employeeId && !entry.employeeId) entry.employeeId = employeeId;
      entries.set(userId, entry);
    };

    const projects = await Project.find(
      { _id: { $in: projectIds } },
      { managerId: 1, teamLeaderId: 1 }
    ).lean();
    // reportingManagerId may be populated; always reduce to the id string.
    const reportingManagerId = toIdString(employee.reportingManagerId as never);
    const employeeIds = [
      ...projects.flatMap((p) => [toIdString(p.managerId), toIdString(p.teamLeaderId)]),
      reportingManagerId,
    ].filter((id): id is string => Boolean(id));
    const userByEmployee = await accessService.employeeIdsToUserIds(employeeIds);

    for (const p of projects) {
      const pid = String(p._id);
      if (p.managerId) add(userByEmployee.get(String(p.managerId)), 'project_manager', pid, String(p.managerId));
      if (p.teamLeaderId) add(userByEmployee.get(String(p.teamLeaderId)), 'team_leader', pid, String(p.teamLeaderId));
    }
    if (reportingManagerId) {
      add(userByEmployee.get(reportingManagerId), 'reporting_manager', undefined, reportingManagerId);
    }

    const receivePerm = await Permission.findOne({ key: PERMISSIONS.EOD_RECEIVE_ALL, isActive: true }, { _id: 1 }).lean();
    if (receivePerm) {
      const roles = await Role.find({ permissions: receivePerm._id, isActive: true }, { slug: 1 }).lean();
      const slugByRoleId = new Map(roles.map((r) => [String(r._id), r.slug]));
      const leaders = await User.find(
        { roles: { $in: roles.map((r) => r._id) }, isActive: true },
        { roles: 1, employeeId: 1 }
      ).lean();
      for (const u of leaders) {
        const slugs = (u.roles ?? []).map((r) => slugByRoleId.get(String(r))).filter(Boolean) as string[];
        const label = slugs.includes('managing_director')
          ? 'managing_director'
          : slugs.includes('director')
            ? 'director'
            : 'leadership';
        add(String(u._id), label, undefined, u.employeeId ? String(u.employeeId) : undefined);
      }
    }

    const users = await User.find(
      { _id: { $in: Array.from(entries.keys()) }, isActive: true },
      { firstName: 1, lastName: 1, email: 1 }
    ).lean();

    return users.map((u) => {
      const entry = entries.get(String(u._id))!;
      return {
        userId: u._id,
        employeeId: entry.employeeId ? new Types.ObjectId(entry.employeeId) : undefined,
        name: `${u.firstName} ${u.lastName}`.trim(),
        email: u.email,
        roles: Array.from(entry.roles),
        projectIds: Array.from(entry.projectIds).map((id) => new Types.ObjectId(id)),
        inAppStatus: 'pending' as const,
        emailStatus: 'pending' as const,
      };
    });
  }

  /**
   * Creates (or returns) the EOD report for a checkout inside the checkout
   * transaction. The unique (employeeId, dateKey) index makes this idempotent.
   */
  async createForCheckout(
    input: {
      employeeId: string;
      userId: string;
      attendanceId: Types.ObjectId;
      dateKey: string;
      workUpdate?: EodWorkUpdate;
    },
    session: ClientSession
  ): Promise<{ report: LeanReport; created: boolean }> {
    const existing = await EodReport.findOne({ employeeId: input.employeeId, dateKey: input.dateKey })
      .session(session)
      .lean<LeanReport>();
    if (existing) return { report: existing, created: false };

    const hasUpdate = Boolean(
      input.workUpdate && Object.values(input.workUpdate).some((v) => v && String(v).trim())
    );
    const [report] = await EodReport.create(
      [
        {
          employeeId: input.employeeId,
          userId: input.userId,
          dateKey: input.dateKey,
          attendanceId: input.attendanceId,
          source: 'checkout',
          status: 'queued',
          workUpdate: hasUpdate ? input.workUpdate : undefined,
          submittedAt: new Date(),
        },
      ],
      { session }
    );
    return { report: report.toObject() as LeanReport, created: true };
  }

  /** Report for an employee who never checked out (scheduled automation policy). */
  async createScheduled(attendance: { _id: Types.ObjectId; employeeId: Types.ObjectId; dateKey: string }) {
    const userMap = await accessService.employeeIdsToUserIds([String(attendance.employeeId)]);
    try {
      const report = await EodReport.create({
        employeeId: attendance.employeeId,
        userId: userMap.get(String(attendance.employeeId)),
        dateKey: attendance.dateKey,
        attendanceId: attendance._id,
        source: 'scheduled',
        status: 'queued',
      });
      return report.toObject() as LeanReport;
    } catch (err) {
      if ((err as { code?: number }).code === 11000) return null;
      throw err;
    }
  }

  /** Atomically claims a report for processing so concurrent workers never double-deliver. */
  private async claim(reportId: string): Promise<LeanReport | null> {
    const staleBefore = new Date(Date.now() - 10 * 60 * 1000);
    return EodReport.findOneAndUpdate(
      {
        _id: reportId,
        attempts: { $lt: MAX_EOD_ATTEMPTS },
        $or: [
          { status: { $in: ['queued', 'failed'] } },
          { status: 'processing', updatedAt: { $lt: staleBefore } },
        ],
      },
      { $set: { status: 'processing' }, $inc: { attempts: 1 } },
      { returnDocument: 'after' }
    ).lean<LeanReport>();
  }

  /**
   * Generates the snapshot and delivers it. Safe to call repeatedly: delivered
   * recipients are skipped and notifications use dedupe keys. Throws on
   * failure so BullMQ (or the in-process fallback) retries.
   */
  async process(reportId: string) {
    const report = await this.claim(reportId);
    if (!report) return { skipped: true };

    try {
      const employee = await Employee.findById(report.employeeId)
        .populate({ path: 'departmentId', select: 'name' })
        .populate({ path: 'reportingManagerId', select: 'firstName lastName' })
        .lean();
      if (!employee) throw new Error('Employee not found for EOD report');

      const attendance = report.attendanceId
        ? await Attendance.findById(report.attendanceId).lean()
        : await Attendance.findOne({ employeeId: report.employeeId, dateKey: report.dateKey }).lean();

      const userId = report.userId ? String(report.userId) : undefined;
      const activity = await this.buildActivity(String(employee._id), userId, report.dateKey);
      const resolved = await this.resolveRecipients(employee, activity.projectIds, userId);

      // Preserve delivery state from previous attempts.
      const previous = new Map((report.recipients ?? []).map((r) => [String(r.userId), r]));
      const recipients: IEodRecipient[] = resolved.map((r) => {
        const prev = previous.get(String(r.userId));
        return prev ? { ...r, inAppStatus: prev.inAppStatus, emailStatus: prev.emailStatus, deliveredAt: prev.deliveredAt } : r;
      }) as IEodRecipient[];

      const dept = employee.departmentId as unknown as { name?: string } | null;
      const rm = employee.reportingManagerId as unknown as { firstName?: string; lastName?: string } | null;
      const snapshot = {
        employeeSnapshot: {
          name: `${employee.firstName} ${employee.lastName}`.trim(),
          employeeCode: employee.employeeCode,
          department: dept?.name,
          designation: employee.designation,
          reportingManager: rm ? `${rm.firstName ?? ''} ${rm.lastName ?? ''}`.trim() : undefined,
        },
        attendanceSnapshot: {
          checkInAt: attendance?.checkInAt,
          checkOutAt: attendance?.checkOutAt,
          workingMinutes: attendance?.workingMinutes ?? 0,
          checkedOut: Boolean(attendance?.checkOutAt),
          status: attendance?.status,
        },
        taskActivity: activity.taskActivity,
        projectSummaries: activity.projectSummaries,
        projectIds: activity.projectIds,
        generatedAt: new Date(),
      };

      let anyInAppFailure = false;
      let anyEmailFailure = false;
      const reportUrl = `/eod-reports?id=${reportId}`;
      const title = `EOD Report · ${snapshot.employeeSnapshot.name}`;
      const summaryLine =
        `${snapshot.employeeSnapshot.name} (${report.dateKey}): ` +
        `${activity.taskActivity.completedToday.length} completed, ` +
        `${activity.taskActivity.inProgress.length} in progress, ` +
        `${activity.taskActivity.overdue.length} overdue` +
        (snapshot.attendanceSnapshot.checkedOut
          ? ` · worked ${formatMinutes(snapshot.attendanceSnapshot.workingMinutes)}`
          : ' · not checked out');

      for (const r of recipients) {
        const uid = String(r.userId);
        if (r.inAppStatus !== 'sent') {
          try {
            await notificationService.notifyUser({
              recipientUserId: uid,
              title,
              message: summaryLine,
              type: 'eod_report',
              entityType: 'EodReport',
              entityId: reportId,
              actionUrl: reportUrl,
              actionLabel: 'View Report',
              metadata: { dateKey: report.dateKey, employeeId: String(employee._id), roles: r.roles },
              dedupeKey: `eod:${reportId}:${uid}`,
            });
            r.inAppStatus = 'sent';
            r.deliveredAt = new Date();
          } catch (err) {
            r.inAppStatus = 'failed';
            r.error = (err as Error).message;
            anyInAppFailure = true;
          }
        }
        if (r.emailStatus === 'pending' || r.emailStatus === 'failed') {
          if (!emailService.isConfigured()) {
            r.emailStatus = 'not_configured';
          } else if (!r.email) {
            r.emailStatus = 'skipped';
          } else {
            try {
              await emailService.send({
                to: r.email,
                subject: `[WorkSphere] ${title} — ${report.dateKey}`,
                text: this.renderEmailText({ ...report, ...snapshot } as LeanReport, r.roles),
              });
              r.emailStatus = 'sent';
            } catch (err) {
              r.emailStatus = 'failed';
              r.error = (err as Error).message;
              anyEmailFailure = true;
            }
          }
        }
      }

      const status = anyInAppFailure ? 'failed' : anyEmailFailure ? 'partially_delivered' : 'delivered';
      await EodReport.updateOne(
        { _id: reportId },
        {
          $set: {
            ...snapshot,
            recipients,
            status,
            deliveredAt: status === 'failed' ? undefined : new Date(),
            lastError: anyInAppFailure
              ? 'One or more in-app deliveries failed'
              : recipients.length === 0
                ? 'No recipients could be resolved from the project hierarchy'
                : undefined,
          },
        }
      );

      if (status !== 'failed' && userId) {
        await notificationService.notifyUser({
          recipientUserId: userId,
          title: 'EOD Report Submitted',
          message:
            recipients.length > 0
              ? `Your EOD report for ${report.dateKey} was delivered to ${recipients.length} recipient(s).`
              : `Your EOD report for ${report.dateKey} was saved. No managers are configured to receive it yet.`,
          type: 'eod_report',
          entityType: 'EodReport',
          entityId: reportId,
          actionUrl: reportUrl,
          actionLabel: 'View Report',
          dedupeKey: `eod-confirm:${reportId}`,
        });
      }

      if (anyInAppFailure) throw new Error('EOD in-app delivery failed for some recipients');
      return { status, recipients: recipients.length };
    } catch (err) {
      await EodReport.updateOne(
        { _id: reportId, status: 'processing' },
        { $set: { status: 'failed', lastError: (err as Error).message } }
      );
      throw err;
    }
  }

  private renderEmailText(report: LeanReport, roles: string[]) {
    const a = report.taskActivity;
    const w = report.workUpdate ?? {};
    const att = report.attendanceSnapshot;
    const lines = [
      `End-of-Day Report — ${report.dateKey}`,
      `You are receiving this as: ${roles.map((r) => RECIPIENT_ROLE_LABELS[r] ?? r).join(', ')}`,
      '',
      `Employee: ${report.employeeSnapshot?.name} (${report.employeeSnapshot?.employeeCode})`,
      `Department: ${report.employeeSnapshot?.department ?? '—'} · Designation: ${report.employeeSnapshot?.designation ?? '—'}`,
      `Reporting manager: ${report.employeeSnapshot?.reportingManager ?? '—'}`,
      `Check-in: ${att?.checkInAt ? new Date(att.checkInAt).toLocaleString('en-IN', { timeZone: env.orgTimezone }) : '—'}`,
      `Check-out: ${att?.checkOutAt ? new Date(att.checkOutAt).toLocaleString('en-IN', { timeZone: env.orgTimezone }) : 'Not checked out'}`,
      `Working hours: ${formatMinutes(att?.workingMinutes ?? 0)}`,
      '',
      'SYSTEM-TRACKED TASK ACTIVITY',
      `Completed today: ${a?.completedToday.length ?? 0}`,
      `In progress: ${a?.inProgress.length ?? 0} · Pending: ${a?.pending.length ?? 0} · Overdue: ${a?.overdue.length ?? 0}`,
      ...(a?.statusChanges ?? []).map(
        (c) =>
          `- ${c.taskTitle}: ${c.previousStatus ? TASK_STATUS_LABELS[c.previousStatus as keyof typeof TASK_STATUS_LABELS] : '—'} → ${TASK_STATUS_LABELS[c.newStatus as keyof typeof TASK_STATUS_LABELS] ?? c.newStatus} (${c.reason})`
      ),
      '',
      'EMPLOYEE-SUBMITTED UPDATE',
      w.workCompleted || w.currentProgress || w.pendingWork || w.blockers || w.additionalComments
        ? [
            `Work completed: ${w.workCompleted ?? '—'}`,
            `Current progress: ${w.currentProgress ?? '—'}`,
            `Pending work: ${w.pendingWork ?? '—'}`,
            `Blockers: ${w.blockers ?? '—'}`,
            `Comments: ${w.additionalComments ?? '—'}`,
          ].join('\n')
        : 'No update was submitted by the employee.',
      '',
      `Open in WorkSphere: ${env.appPublicUrl}/eod-reports?id=${String(report._id)}`,
    ];
    return lines.join('\n');
  }

  /** Visibility: own reports; reports you received (eod.read.team); everything (eod.read.all). */
  private async buildVisibilityFilter(user: AuthenticatedUser) {
    if (accessService.hasPermission(user, PERMISSIONS.EOD_READ_ALL)) return {};
    const employeeId = await accessService.resolveEmployeeId(user);
    const or: Record<string, unknown>[] = [];
    if (employeeId) or.push({ employeeId: new Types.ObjectId(employeeId) });
    if (accessService.hasPermission(user, PERMISSIONS.EOD_READ_TEAM)) {
      or.push({ 'recipients.userId': new Types.ObjectId(user.userId) });
    }
    return or.length > 0 ? { $or: or } : { _id: { $in: [] } };
  }

  async list(
    user: AuthenticatedUser,
    pagination: PaginationOptions,
    filters: {
      scope?: 'mine' | 'team';
      dateFrom?: string;
      dateTo?: string;
      status?: string;
      projectId?: string;
      employeeId?: string;
    }
  ) {
    const and: Record<string, unknown>[] = [await this.buildVisibilityFilter(user)];
    const employeeId = await accessService.resolveEmployeeId(user);
    if (filters.scope === 'mine') {
      and.push({ employeeId: employeeId ? new Types.ObjectId(employeeId) : null });
    } else if (filters.scope === 'team') {
      and.push({ 'recipients.userId': new Types.ObjectId(user.userId) });
    }
    if (filters.dateFrom || filters.dateTo) {
      const range: Record<string, string> = {};
      if (filters.dateFrom) range.$gte = filters.dateFrom;
      if (filters.dateTo) range.$lte = filters.dateTo;
      and.push({ dateKey: range });
    }
    if (filters.status) and.push({ status: filters.status });
    if (filters.projectId) and.push({ projectIds: new Types.ObjectId(filters.projectId) });
    if (filters.employeeId) and.push({ employeeId: new Types.ObjectId(filters.employeeId) });
    if (pagination.search) {
      const pattern = escapeRegex(pagination.search);
      and.push({
        $or: [
          { 'employeeSnapshot.name': { $regex: pattern, $options: 'i' } },
          { 'employeeSnapshot.employeeCode': { $regex: pattern, $options: 'i' } },
        ],
      });
    }
    const match = { $and: and };
    const sortField = ['dateKey', 'createdAt', 'status'].includes(pagination.sortBy)
      ? pagination.sortBy
      : 'dateKey';
    const sort: Record<string, 1 | -1> = { [sortField]: pagination.sortOrder === 'asc' ? 1 : -1, _id: -1 };
    const size = (path: string) => ({ $size: { $ifNull: [path, []] } });

    const [items, totalItems] = await Promise.all([
      EodReport.aggregate([
        { $match: match },
        { $sort: sort },
        { $skip: (pagination.page - 1) * pagination.limit },
        { $limit: pagination.limit },
        {
          $lookup: {
            from: 'projects',
            localField: 'projectIds',
            foreignField: '_id',
            as: 'projects',
            pipeline: [{ $project: { name: 1, code: 1 } }],
          },
        },
        {
          $project: {
            employeeId: 1,
            dateKey: 1,
            source: 1,
            status: 1,
            submittedAt: 1,
            generatedAt: 1,
            deliveredAt: 1,
            createdAt: 1,
            attempts: 1,
            lastError: 1,
            employeeSnapshot: 1,
            attendanceSnapshot: 1,
            projects: 1,
            hasWorkUpdate: { $gt: [{ $strLenCP: { $ifNull: ['$workUpdate.workCompleted', ''] } }, 0] },
            recipients: { name: 1, roles: 1, inAppStatus: 1, emailStatus: 1, deliveredAt: 1 },
            counts: {
              completedToday: size('$taskActivity.completedToday'),
              inProgress: size('$taskActivity.inProgress'),
              overdue: size('$taskActivity.overdue'),
              statusChanges: size('$taskActivity.statusChanges'),
            },
          },
        },
      ]),
      EodReport.countDocuments(match),
    ]);

    const totalPages = Math.max(1, Math.ceil(totalItems / pagination.limit));
    return {
      items,
      meta: {
        page: pagination.page,
        limit: pagination.limit,
        totalItems,
        totalPages,
        hasNextPage: pagination.page < totalPages,
        hasPrevPage: pagination.page > 1,
      },
    };
  }

  async getById(user: AuthenticatedUser, id: string) {
    const visibility = await this.buildVisibilityFilter(user);
    const report = await EodReport.findOne({ $and: [{ _id: new Types.ObjectId(id) }, visibility] })
      .populate({ path: 'projectIds', select: 'name code' })
      .lean();
    if (!report) throw new ApiError(404, 'EOD report not found');
    return report;
  }

  /** Today's system-tracked activity for the checkout dialog (nothing is saved). */
  async preview(user: AuthenticatedUser) {
    const employeeId = await accessService.resolveEmployeeId(user);
    if (!employeeId) throw new ApiError(400, 'Your account is not linked to an employee profile');
    const dateKey = getOrgDateKey();
    const [activity, existing] = await Promise.all([
      this.buildActivity(employeeId, user.userId, dateKey),
      EodReport.findOne({ employeeId, dateKey }, { status: 1, source: 1, submittedAt: 1 }).lean(),
    ]);
    const projects = await Project.find({ _id: { $in: activity.projectIds } }, { name: 1, code: 1 }).lean();
    return { dateKey, ...activity, projects, existingReport: existing };
  }

  async markForRetry(user: AuthenticatedUser, id: string) {
    const report = await EodReport.findOneAndUpdate(
      { _id: id, status: { $in: ['failed', 'partially_delivered'] } },
      { $set: { status: 'failed', attempts: 0 } },
      { returnDocument: 'after' }
    ).lean();
    if (!report) throw new ApiError(409, 'Only failed or partially delivered reports can be retried');
    // Reset failed email deliveries so they are attempted again.
    await EodReport.updateOne(
      { _id: id },
      { $set: { 'recipients.$[r].emailStatus': 'pending' } },
      { arrayFilters: [{ 'r.emailStatus': 'failed' }] }
    );
    await AuditLog.create({
      actorUserId: user.userId,
      action: 'eod.retry',
      entityType: 'EodReport',
      entityId: report._id,
    });
    return report;
  }
}

export const eodService = new EodService();
