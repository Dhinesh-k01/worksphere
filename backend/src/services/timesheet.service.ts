import { Types } from 'mongoose';
import { PERMISSIONS } from '../config/permissions.js';
import { Employee, TimeEntry, Timesheet } from '../models/index.js';
import { TimesheetPeriodType } from '../models/Timesheet.model.js';
import { auditLogRepository } from '../repositories/auditLog.repository.js';
import { timesheetRepository } from '../repositories/timesheet.repository.js';
import { AuthenticatedUser } from '../types/auth.types.js';
import { PaginationOptions } from '../types/pagination.types.js';
import { ApiError } from '../utils/ApiError.js';
import { getOrgDateKey, shiftDateKey } from '../utils/orgTime.js';
import { accessService } from './access.service.js';
import { RequestMeta } from './auth.service.js';
import { notificationService } from './notification.service.js';

export const computeTimesheetPeriodBounds = (
  periodType: TimesheetPeriodType,
  anchorDateKey: string
): { periodStart: string; periodEnd: string } => {
  if (periodType === 'daily') {
    return { periodStart: anchorDateKey, periodEnd: anchorDateKey };
  }
  if (periodType === 'monthly') {
    const [y, m] = anchorDateKey.split('-').map(Number);
    const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const ym = `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}`;
    return {
      periodStart: `${ym}-01`,
      periodEnd: `${ym}-${String(lastDay).padStart(2, '0')}`,
    };
  }
  // Weekly: Monday to Sunday
  const [y, m, d] = anchorDateKey.split('-').map(Number);
  const utcDay = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0=Sun..6=Sat
  const offsetToMon = utcDay === 0 ? -6 : 1 - utcDay;
  const periodStart = shiftDateKey(anchorDateKey, offsetToMon);
  const periodEnd = shiftDateKey(periodStart, 6);
  return { periodStart, periodEnd };
};

export const summarizeTimesheetEntries = (
  entries: Array<{
    _id: unknown;
    durationMinutes: number;
    billable: boolean;
    projectId: { _id?: unknown; name?: string; code?: string } | unknown;
  }>
) => {
  let totalMinutes = 0;
  let billableMinutes = 0;
  let nonBillableMinutes = 0;
  const projectMap = new Map<
    string,
    {
      projectId: Types.ObjectId;
      projectName: string;
      projectCode: string;
      minutes: number;
      billableMinutes: number;
    }
  >();

  for (const e of entries) {
    const mins = e.durationMinutes ?? 0;
    totalMinutes += mins;
    if (e.billable) billableMinutes += mins;
    else nonBillableMinutes += mins;

    const proj = e.projectId as { _id?: unknown; name?: string; code?: string } | null;
    const pidStr = String(proj?._id ?? e.projectId);
    const existing = projectMap.get(pidStr) ?? {
      projectId: new Types.ObjectId(pidStr),
      projectName: proj?.name ?? 'Project',
      projectCode: proj?.code ?? '',
      minutes: 0,
      billableMinutes: 0,
    };
    existing.minutes += mins;
    if (e.billable) existing.billableMinutes += mins;
    projectMap.set(pidStr, existing);
  }

  return {
    timeEntryIds: entries.map((e) => new Types.ObjectId(String(e._id))),
    totalMinutes,
    billableMinutes,
    nonBillableMinutes,
    projectBreakdown: Array.from(projectMap.values()).sort((a, b) => b.minutes - a.minutes),
  };
};

const POPULATE_TIMESHEET = [
  { path: 'employeeId', select: 'firstName lastName employeeCode email reportingManagerId' },
  { path: 'reportingManagerId', select: 'firstName lastName employeeCode email' },
  { path: 'reviewedBy', select: 'firstName lastName email' },
  { path: 'approvalHistory.actorUserId', select: 'firstName lastName email' },
];

export class TimesheetService {
  private async requireEmployee(actor: AuthenticatedUser) {
    const empId = await accessService.resolveEmployeeId(actor);
    if (!empId) {
      throw new ApiError(400, 'Your user account is not linked to an employee profile');
    }
    const emp = await Employee.findById(empId, { _id: 1, reportingManagerId: 1 }).lean();
    if (!emp) throw new ApiError(404, 'Employee profile not found');
    return emp;
  }

  async generateOrRefreshDraft(
    input: { periodType: TimesheetPeriodType; anchorDateKey?: string },
    actor: AuthenticatedUser,
    meta: RequestMeta
  ) {
    const emp = await this.requireEmployee(actor);
    const anchor = input.anchorDateKey ?? getOrgDateKey(new Date());
    const { periodStart, periodEnd } = computeTimesheetPeriodBounds(input.periodType, anchor);

    const existing = await Timesheet.findOne({
      employeeId: emp._id,
      periodType: input.periodType,
      periodStart,
      periodEnd,
    });

    if (existing && !['draft', 'rejected'].includes(existing.status)) {
      return this.getTimesheetById(String(existing._id), actor);
    }

    const entryFilter: Record<string, unknown> = {
      employeeId: emp._id,
      dateKey: { $gte: periodStart, $lte: periodEnd },
      $or: [{ timesheetId: null }, ...(existing ? [{ timesheetId: existing._id }] : [])],
    };

    const entries = await TimeEntry.find(entryFilter)
      .populate('projectId', 'name code')
      .select('_id durationMinutes billable projectId')
      .lean();

    const summary = summarizeTimesheetEntries(entries);

    if (existing) {
      existing.timeEntryIds = summary.timeEntryIds;
      existing.totalMinutes = summary.totalMinutes;
      existing.billableMinutes = summary.billableMinutes;
      existing.nonBillableMinutes = summary.nonBillableMinutes;
      existing.projectBreakdown = summary.projectBreakdown;
      await existing.save();
      return this.getTimesheetById(String(existing._id), actor);
    }

    const created = await timesheetRepository.create({
      employeeId: emp._id as unknown as never,
      userId: new Types.ObjectId(actor.userId) as unknown as never,
      reportingManagerId: emp.reportingManagerId
        ? (emp.reportingManagerId as unknown as never)
        : null,
      periodType: input.periodType,
      periodStart,
      periodEnd,
      ...summary,
      status: 'draft',
      approvalHistory: [
        {
          action: 'created',
          comment: `Generated ${input.periodType} timesheet (${periodStart} to ${periodEnd})`,
          actorUserId: new Types.ObjectId(actor.userId),
          actorAt: new Date(),
        },
      ],
    });

    await auditLogRepository.create({
      actorUserId: actor.userId as unknown as never,
      action: 'timesheet.draft_create',
      entityType: 'Timesheet',
      entityId: created._id as never,
      metadata: { periodType: input.periodType, periodStart, periodEnd, totalMinutes: summary.totalMinutes },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return this.getTimesheetById(String(created._id), actor);
  }

  async submitTimesheet(
    id: string,
    notes: string | undefined,
    actor: AuthenticatedUser,
    meta: RequestMeta
  ) {
    const emp = await this.requireEmployee(actor);
    const ts = await Timesheet.findById(id);
    if (!ts) throw new ApiError(404, 'Timesheet not found');
    if (String(ts.employeeId) !== String(emp._id)) {
      throw new ApiError(403, 'You can only submit your own timesheets');
    }
    if (!['draft', 'rejected'].includes(ts.status)) {
      throw new ApiError(400, `Cannot submit a timesheet with status "${ts.status}"`);
    }

    // Refresh eligible entries right before locking on submission
    const entries = await TimeEntry.find({
      employeeId: emp._id,
      dateKey: { $gte: ts.periodStart, $lte: ts.periodEnd },
      $or: [{ timesheetId: null }, { timesheetId: ts._id }],
    })
      .populate('projectId', 'name code')
      .select('_id durationMinutes billable projectId')
      .lean();

    if (entries.length === 0) {
      throw new ApiError(400, 'Cannot submit an empty timesheet with no time entries');
    }

    const summary = summarizeTimesheetEntries(entries);
    const isResubmit = ts.status === 'rejected';
    ts.timeEntryIds = summary.timeEntryIds;
    ts.totalMinutes = summary.totalMinutes;
    ts.billableMinutes = summary.billableMinutes;
    ts.nonBillableMinutes = summary.nonBillableMinutes;
    ts.projectBreakdown = summary.projectBreakdown;
    ts.status = isResubmit ? 'resubmitted' : 'submitted';
    ts.submittedAt = new Date();
    if (notes !== undefined) ts.notes = notes.trim();
    ts.rejectionReason = '';
    ts.approvalHistory.unshift({
      action: isResubmit ? 'resubmitted' : 'submitted',
      comment: notes?.trim() ?? '',
      actorUserId: new Types.ObjectId(actor.userId),
      actorAt: new Date(),
    });

    await ts.save();

    // Lock time entries to this timesheet
    await TimeEntry.updateMany(
      { _id: { $in: summary.timeEntryIds } },
      { $set: { timesheetId: ts._id } }
    );

    await auditLogRepository.create({
      actorUserId: actor.userId as unknown as never,
      action: `timesheet.${ts.status}`,
      entityType: 'Timesheet',
      entityId: id as unknown as never,
      metadata: { totalMinutes: ts.totalMinutes, periodStart: ts.periodStart, periodEnd: ts.periodEnd },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    if (ts.reportingManagerId) {
      const userMap = await accessService.employeeIdsToUserIds([String(ts.reportingManagerId)]);
      const managerUserId = userMap.get(String(ts.reportingManagerId));
      if (managerUserId) {
        await notificationService.notifyUser({
          recipientUserId: managerUserId,
          title: 'Timesheet Submitted',
          message: `${actor.firstName} ${actor.lastName} ${ts.status} a ${ts.periodType} timesheet (${ts.periodStart} to ${ts.periodEnd}).`,
          type: 'system',
          entityType: 'Timesheet',
          entityId: id,
          actionUrl: '/timesheets',
          actionLabel: 'Review Timesheet',
        });
      }
    }

    return this.getTimesheetById(id, actor);
  }

  async reviewTimesheet(
    id: string,
    status: 'approved' | 'rejected',
    comment: string | undefined,
    actor: AuthenticatedUser,
    meta: RequestMeta
  ) {
    const ts = await Timesheet.findById(id);
    if (!ts) throw new ApiError(404, 'Timesheet not found');
    if (!['submitted', 'resubmitted'].includes(ts.status)) {
      throw new ApiError(400, 'Only submitted or resubmitted timesheets can be reviewed');
    }

    ts.status = status;
    ts.reviewedBy = new Types.ObjectId(actor.userId);
    ts.reviewedAt = new Date();
    ts.rejectionReason = status === 'rejected' ? (comment?.trim() ?? '') : '';
    ts.approvalHistory.unshift({
      action: status,
      comment: comment?.trim() ?? '',
      actorUserId: new Types.ObjectId(actor.userId),
      actorAt: new Date(),
    });
    await ts.save();

    if (status === 'approved') {
      await TimeEntry.updateMany(
        { _id: { $in: ts.timeEntryIds } },
        {
          $set: {
            approvalStatus: 'approved',
            approvedBy: new Types.ObjectId(actor.userId),
            approvedAt: new Date(),
          },
        }
      );
    } else {
      // Unlock entries so employee can correct and resubmit
      await TimeEntry.updateMany(
        { _id: { $in: ts.timeEntryIds } },
        {
          $set: {
            timesheetId: null,
            approvalStatus: 'rejected',
            rejectionReason: comment?.trim() ?? '',
          },
        }
      );
    }

    await auditLogRepository.create({
      actorUserId: actor.userId as unknown as never,
      action: `timesheet.${status}`,
      entityType: 'Timesheet',
      entityId: id as unknown as never,
      metadata: { comment: comment ?? '' },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    await notificationService.notifyUser({
      recipientUserId: String(ts.userId),
      title: `Timesheet ${status === 'approved' ? 'Approved' : 'Rejected'}`,
      message: `Your ${ts.periodType} timesheet (${ts.periodStart} to ${ts.periodEnd}) was ${status}${comment ? `: ${comment}` : '.'}`,
      type: 'system',
      entityType: 'Timesheet',
      entityId: id,
      actionUrl: '/timesheets',
      actionLabel: 'View Timesheet',
    });

    return this.getTimesheetById(id, actor);
  }

  async reopenApprovedTimesheet(
    id: string,
    reason: string,
    actor: AuthenticatedUser,
    meta: RequestMeta
  ) {
    const ts = await Timesheet.findById(id);
    if (!ts) throw new ApiError(404, 'Timesheet not found');
    if (ts.status !== 'approved') {
      throw new ApiError(400, 'Only approved timesheets can be reopened for adjustment');
    }

    ts.status = 'rejected';
    ts.rejectionReason = `Reopened for adjustment: ${reason.trim()}`;
    ts.approvalHistory.unshift({
      action: 'reopened',
      comment: reason.trim(),
      actorUserId: new Types.ObjectId(actor.userId),
      actorAt: new Date(),
    });
    await ts.save();

    await TimeEntry.updateMany(
      { _id: { $in: ts.timeEntryIds } },
      { $set: { timesheetId: null, approvalStatus: 'pending' } }
    );

    await auditLogRepository.create({
      actorUserId: actor.userId as unknown as never,
      action: 'timesheet.reopened',
      entityType: 'Timesheet',
      entityId: id as unknown as never,
      metadata: { reason: reason.trim() },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return this.getTimesheetById(id, actor);
  }

  async listTimesheets(
    actor: AuthenticatedUser,
    pagination: PaginationOptions,
    filters: {
      scope?: 'mine' | 'team';
      periodType?: string;
      status?: string;
      employeeId?: string;
    } = {}
  ) {
    const query: Record<string, unknown> = {};
    const canViewTeam =
      accessService.hasPermission(actor, PERMISSIONS.TIMESHEET_READ_TEAM) ||
      accessService.hasPermission(actor, PERMISSIONS.TIMESHEET_APPROVE);

    if (filters.scope === 'team' && canViewTeam) {
      if (filters.employeeId) query.employeeId = new Types.ObjectId(filters.employeeId);
    } else {
      const empId = await accessService.resolveEmployeeId(actor);
      if (!empId) query._id = { $in: [] };
      else query.employeeId = new Types.ObjectId(empId);
    }

    if (filters.periodType) query.periodType = filters.periodType;
    if (filters.status) query.status = filters.status;

    return timesheetRepository.findPaginated(query, pagination, {
      populate: POPULATE_TIMESHEET,
    });
  }

  async getTimesheetById(id: string, actor: AuthenticatedUser) {
    const ts = await timesheetRepository.findById(id, {
      populate: [
        ...POPULATE_TIMESHEET,
        {
          path: 'timeEntryIds',
          populate: [
            { path: 'projectId', select: 'name code' },
            { path: 'taskId', select: 'title' },
          ],
        },
      ],
    });
    if (!ts) throw new ApiError(404, 'Timesheet not found');

    const canViewTeam =
      accessService.hasPermission(actor, PERMISSIONS.TIMESHEET_READ_TEAM) ||
      accessService.hasPermission(actor, PERMISSIONS.TIMESHEET_APPROVE);
    if (!canViewTeam) {
      const empId = await accessService.resolveEmployeeId(actor);
      const tsEmpId = String(
        (ts.employeeId as unknown as { _id?: unknown })?._id ?? ts.employeeId
      );
      if (!empId || tsEmpId !== empId) {
        throw new ApiError(403, 'Access denied');
      }
    }
    return ts;
  }
}

export const timesheetService = new TimesheetService();
