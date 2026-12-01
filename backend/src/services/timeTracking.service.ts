import { Types } from 'mongoose';
import { PERMISSIONS } from '../config/permissions.js';
import { ActiveTimer, Project, Task, TimeEntry } from '../models/index.js';
import { auditLogRepository } from '../repositories/auditLog.repository.js';
import { timeEntryRepository } from '../repositories/timeEntry.repository.js';
import { emitToUsers } from '../sockets/socket.js';
import { AuthenticatedUser } from '../types/auth.types.js';
import { PaginationOptions } from '../types/pagination.types.js';
import { ApiError } from '../utils/ApiError.js';
import { getOrgDateKey, shiftDateKey } from '../utils/orgTime.js';
import { escapeRegex } from '../utils/regex.js';
import { accessService } from './access.service.js';
import { RequestMeta } from './auth.service.js';

export const calculateTimerDurations = (params: {
  startedAt: Date;
  now: Date;
  status: 'running' | 'paused';
  pausedAt?: Date | null;
  accumulatedBreakSeconds: number;
}): { durationMinutes: number; breakMinutes: number; workedSeconds: number } => {
  const totalElapsedSec = Math.max(0, Math.floor((params.now.getTime() - params.startedAt.getTime()) / 1000));
  const currentPauseSec =
    params.status === 'paused' && params.pausedAt
      ? Math.max(0, Math.floor((params.now.getTime() - params.pausedAt.getTime()) / 1000))
      : 0;
  const totalBreakSec = Math.max(0, (params.accumulatedBreakSeconds || 0) + currentPauseSec);
  const workedSeconds = Math.max(60, totalElapsedSec - totalBreakSec);
  return {
    durationMinutes: Math.max(1, Math.round(workedSeconds / 60)),
    breakMinutes: Math.round(totalBreakSec / 60),
    workedSeconds,
  };
};

export const computeEntryDurationMinutes = (
  startTime: Date,
  endTime: Date,
  breakMinutes = 0
): number => {
  const grossMinutes = Math.round((endTime.getTime() - startTime.getTime()) / 60000);
  const net = grossMinutes - Math.max(0, breakMinutes);
  if (net < 1) {
    throw new ApiError(400, 'Net working duration must be at least 1 minute after breaks');
  }
  return net;
};

const POPULATE_ENTRY = [
  { path: 'employeeId', select: 'firstName lastName employeeCode email' },
  { path: 'projectId', select: 'name code' },
  { path: 'taskId', select: 'title status' },
  { path: 'approvedBy', select: 'firstName lastName email' },
];

export class TimeTrackingService {
  private async requireEmployeeId(actor: AuthenticatedUser): Promise<string> {
    const empId = await accessService.resolveEmployeeId(actor);
    if (!empId) {
      throw new ApiError(400, 'Your user account is not linked to an employee profile');
    }
    return empId;
  }

  private async validateProjectAndTask(
    actor: AuthenticatedUser,
    projectId: string,
    taskId?: string | null
  ) {
    const project = await Project.findById(projectId).lean();
    if (!project || !(await accessService.canAccessProject(actor, project as never))) {
      throw new ApiError(404, 'Project not found or access denied');
    }
    if (taskId) {
      const task = await Task.findById(taskId, { _id: 1, projectId: 1 }).lean();
      if (!task || String(task.projectId) !== String(projectId)) {
        throw new ApiError(400, 'Task does not belong to the selected project');
      }
    }
  }

  private async ensureNoOverlap(
    employeeId: string,
    startTime: Date,
    endTime: Date,
    excludeId?: string
  ) {
    const filter: Record<string, unknown> = {
      employeeId: new Types.ObjectId(employeeId),
      startTime: { $lt: endTime },
      endTime: { $gt: startTime },
    };
    if (excludeId) {
      filter._id = { $ne: new Types.ObjectId(excludeId) };
    }
    const overlap = await TimeEntry.findOne(filter, { _id: 1, startTime: 1, endTime: 1 }).lean();
    if (overlap) {
      throw new ApiError(409, 'Time entry overlaps with an existing tracked entry');
    }
  }

  async getActiveTimer(actor: AuthenticatedUser) {
    const employeeId = await accessService.resolveEmployeeId(actor);
    if (!employeeId) return null;
    return ActiveTimer.findOne({ employeeId: new Types.ObjectId(employeeId) })
      .populate('projectId', 'name code')
      .populate('taskId', 'title status')
      .lean()
      .exec();
  }

  async startTimer(
    input: {
      projectId: string;
      taskId?: string | null;
      description?: string;
      billable?: boolean;
      clientRequestId?: string;
    },
    actor: AuthenticatedUser,
    meta: RequestMeta
  ) {
    const employeeId = await this.requireEmployeeId(actor);
    await this.validateProjectAndTask(actor, input.projectId, input.taskId);

    const existing = await ActiveTimer.findOne({ employeeId: new Types.ObjectId(employeeId) });
    if (existing) {
      if (input.clientRequestId && existing.clientRequestId === input.clientRequestId) {
        return ActiveTimer.findById(existing._id)
          .populate('projectId', 'name code')
          .populate('taskId', 'title status')
          .lean()
          .exec();
      }
      throw new ApiError(
        409,
        'An active timer is already running or paused. Stop it before starting a new timer.'
      );
    }

    const now = new Date();
    const created = await ActiveTimer.create({
      employeeId: new Types.ObjectId(employeeId),
      userId: new Types.ObjectId(actor.userId),
      projectId: new Types.ObjectId(input.projectId),
      taskId: input.taskId ? new Types.ObjectId(input.taskId) : null,
      description: input.description?.trim() ?? '',
      billable: input.billable ?? true,
      startedAt: now,
      lastResumedAt: now,
      status: 'running',
      accumulatedBreakSeconds: 0,
      clientRequestId: input.clientRequestId,
    });

    await auditLogRepository.create({
      actorUserId: actor.userId as unknown as never,
      action: 'time_entry.timer_start',
      entityType: 'ActiveTimer',
      entityId: created._id as never,
      metadata: { projectId: input.projectId, taskId: input.taskId ?? null },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    const populated = await ActiveTimer.findById(created._id)
      .populate('projectId', 'name code')
      .populate('taskId', 'title status')
      .lean()
      .exec();

    emitToUsers([actor.userId], 'timer:updated', populated);
    return populated;
  }

  async pauseTimer(actor: AuthenticatedUser) {
    const employeeId = await this.requireEmployeeId(actor);
    const timer = await ActiveTimer.findOne({ employeeId: new Types.ObjectId(employeeId) });
    if (!timer) throw new ApiError(404, 'No active timer found');
    if (timer.status === 'paused') {
      return ActiveTimer.findById(timer._id)
        .populate('projectId', 'name code')
        .populate('taskId', 'title status')
        .lean()
        .exec();
    }

    timer.status = 'paused';
    timer.pausedAt = new Date();
    await timer.save();

    const populated = await ActiveTimer.findById(timer._id)
      .populate('projectId', 'name code')
      .populate('taskId', 'title status')
      .lean()
      .exec();

    emitToUsers([actor.userId], 'timer:updated', populated);
    return populated;
  }

  async resumeTimer(actor: AuthenticatedUser) {
    const employeeId = await this.requireEmployeeId(actor);
    const timer = await ActiveTimer.findOne({ employeeId: new Types.ObjectId(employeeId) });
    if (!timer) throw new ApiError(404, 'No active timer found');
    if (timer.status === 'running') {
      return ActiveTimer.findById(timer._id)
        .populate('projectId', 'name code')
        .populate('taskId', 'title status')
        .lean()
        .exec();
    }

    const now = new Date();
    const pauseSec = timer.pausedAt
      ? Math.max(0, Math.floor((now.getTime() - timer.pausedAt.getTime()) / 1000))
      : 0;
    timer.accumulatedBreakSeconds = (timer.accumulatedBreakSeconds || 0) + pauseSec;
    timer.pausedAt = null;
    timer.status = 'running';
    timer.lastResumedAt = now;
    await timer.save();

    const populated = await ActiveTimer.findById(timer._id)
      .populate('projectId', 'name code')
      .populate('taskId', 'title status')
      .lean()
      .exec();

    emitToUsers([actor.userId], 'timer:updated', populated);
    return populated;
  }

  async stopTimer(
    input: { description?: string; billable?: boolean; clientRequestId?: string },
    actor: AuthenticatedUser,
    meta: RequestMeta
  ) {
    const employeeId = await this.requireEmployeeId(actor);
    if (input.clientRequestId) {
      const existingEntry = await TimeEntry.findOne({
        employeeId: new Types.ObjectId(employeeId),
        clientRequestId: input.clientRequestId,
      })
        .populate(POPULATE_ENTRY)
        .lean();
      if (existingEntry) return existingEntry;
    }

    const timer = await ActiveTimer.findOne({ employeeId: new Types.ObjectId(employeeId) });
    if (!timer) throw new ApiError(404, 'No active timer found');

    const now = new Date();
    const { durationMinutes, breakMinutes } = calculateTimerDurations({
      startedAt: timer.startedAt,
      now,
      status: timer.status,
      pausedAt: timer.pausedAt,
      accumulatedBreakSeconds: timer.accumulatedBreakSeconds,
    });

    const finalDescription =
      input.description?.trim() || timer.description?.trim() || 'Tracked work session';
    const dateKey = getOrgDateKey(timer.startedAt);

    const entry = await timeEntryRepository.create({
      employeeId: timer.employeeId as unknown as never,
      userId: timer.userId as unknown as never,
      projectId: timer.projectId as unknown as never,
      taskId: timer.taskId as unknown as never,
      dateKey,
      startTime: timer.startedAt,
      endTime: now,
      durationMinutes,
      breakMinutes,
      description: finalDescription,
      billable: input.billable ?? timer.billable,
      entrySource: 'timer',
      approvalStatus: 'pending',
      clientRequestId: input.clientRequestId,
      editHistory: [
        {
          action: 'created',
          newDurationMinutes: durationMinutes,
          newDescription: finalDescription,
          changedBy: new Types.ObjectId(actor.userId),
          changedAt: now,
        },
      ],
    });

    await ActiveTimer.deleteOne({ _id: timer._id });

    await auditLogRepository.create({
      actorUserId: actor.userId as unknown as never,
      action: 'time_entry.timer_stop',
      entityType: 'TimeEntry',
      entityId: entry._id as never,
      metadata: { durationMinutes, breakMinutes, dateKey },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    emitToUsers([actor.userId], 'timer:updated', null);
    return timeEntryRepository.findById(String(entry._id), { populate: POPULATE_ENTRY });
  }

  async createManualEntry(
    input: {
      projectId: string;
      taskId?: string | null;
      startTime: Date;
      endTime: Date;
      breakMinutes?: number;
      description: string;
      billable?: boolean;
      clientRequestId?: string;
    },
    actor: AuthenticatedUser,
    meta: RequestMeta
  ) {
    const employeeId = await this.requireEmployeeId(actor);
    if (input.clientRequestId) {
      const dupReq = await TimeEntry.findOne({
        employeeId: new Types.ObjectId(employeeId),
        clientRequestId: input.clientRequestId,
      })
        .populate(POPULATE_ENTRY)
        .lean();
      if (dupReq) return dupReq;
    }

    await this.validateProjectAndTask(actor, input.projectId, input.taskId);
    const breakMinutes = input.breakMinutes ?? 0;
    const durationMinutes = computeEntryDurationMinutes(
      input.startTime,
      input.endTime,
      breakMinutes
    );

    await this.ensureNoOverlap(employeeId, input.startTime, input.endTime);
    const dateKey = getOrgDateKey(input.startTime);

    const created = await timeEntryRepository.create({
      employeeId: new Types.ObjectId(employeeId) as unknown as never,
      userId: new Types.ObjectId(actor.userId) as unknown as never,
      projectId: new Types.ObjectId(input.projectId) as unknown as never,
      taskId: input.taskId ? (new Types.ObjectId(input.taskId) as unknown as never) : null,
      dateKey,
      startTime: input.startTime,
      endTime: input.endTime,
      durationMinutes,
      breakMinutes,
      description: input.description.trim(),
      billable: input.billable ?? true,
      entrySource: 'manual',
      approvalStatus: 'pending',
      clientRequestId: input.clientRequestId,
      editHistory: [
        {
          action: 'created',
          newDurationMinutes: durationMinutes,
          newDescription: input.description.trim(),
          changedBy: new Types.ObjectId(actor.userId),
          changedAt: new Date(),
        },
      ],
    });

    await auditLogRepository.create({
      actorUserId: actor.userId as unknown as never,
      action: 'time_entry.manual_create',
      entityType: 'TimeEntry',
      entityId: created._id as never,
      metadata: { durationMinutes, dateKey, projectId: input.projectId },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return timeEntryRepository.findById(String(created._id), { populate: POPULATE_ENTRY });
  }

  async updateEntry(
    id: string,
    input: {
      projectId?: string;
      taskId?: string | null;
      startTime?: Date;
      endTime?: Date;
      breakMinutes?: number;
      description?: string;
      billable?: boolean;
      reason?: string;
    },
    actor: AuthenticatedUser,
    meta: RequestMeta
  ) {
    const existing = await TimeEntry.findById(id);
    if (!existing) throw new ApiError(404, 'Time entry not found');

    const actorEmpId = await this.requireEmployeeId(actor);
    const canApprove = accessService.hasPermission(actor, PERMISSIONS.TIME_ENTRY_APPROVE);
    if (String(existing.employeeId) !== actorEmpId && !canApprove) {
      throw new ApiError(403, 'You can only edit your own time entries');
    }
    if (existing.approvalStatus === 'approved' || existing.timesheetId) {
      throw new ApiError(
        400,
        'Approved or submitted timesheet entries cannot be modified directly'
      );
    }

    const nextProjectId = input.projectId ?? String(existing.projectId);
    const nextTaskId = input.taskId !== undefined ? input.taskId : (existing.taskId ? String(existing.taskId) : null);
    if (input.projectId || input.taskId !== undefined) {
      await this.validateProjectAndTask(actor, nextProjectId, nextTaskId);
    }

    const nextStart = input.startTime ?? existing.startTime;
    const nextEnd = input.endTime ?? existing.endTime;
    if (nextEnd <= nextStart) {
      throw new ApiError(400, 'End time must be after start time');
    }
    const nextBreak = input.breakMinutes ?? existing.breakMinutes ?? 0;
    const nextDuration = computeEntryDurationMinutes(nextStart, nextEnd, nextBreak);

    if (input.startTime || input.endTime) {
      await this.ensureNoOverlap(String(existing.employeeId), nextStart, nextEnd, id);
    }

    const prevDuration = existing.durationMinutes;
    const prevDescription = existing.description;

    existing.projectId = new Types.ObjectId(nextProjectId);
    existing.taskId = nextTaskId ? new Types.ObjectId(nextTaskId) : null;
    existing.startTime = nextStart;
    existing.endTime = nextEnd;
    existing.dateKey = getOrgDateKey(nextStart);
    existing.breakMinutes = nextBreak;
    existing.durationMinutes = nextDuration;
    if (input.description !== undefined) existing.description = input.description.trim();
    if (input.billable !== undefined) existing.billable = input.billable;
    if (existing.approvalStatus === 'rejected') {
      existing.approvalStatus = 'pending';
      existing.rejectionReason = '';
    }

    existing.editHistory.unshift({
      action: 'updated',
      previousDurationMinutes: prevDuration,
      newDurationMinutes: nextDuration,
      previousDescription: prevDescription,
      newDescription: existing.description,
      reason: input.reason?.trim() ?? '',
      changedBy: new Types.ObjectId(actor.userId),
      changedAt: new Date(),
    });

    await existing.save();

    await auditLogRepository.create({
      actorUserId: actor.userId as unknown as never,
      action: 'time_entry.update',
      entityType: 'TimeEntry',
      entityId: id as unknown as never,
      metadata: { prevDuration, nextDuration, reason: input.reason ?? '' },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return timeEntryRepository.findById(id, { populate: POPULATE_ENTRY });
  }

  async reviewEntry(
    id: string,
    status: 'approved' | 'rejected',
    reason: string | undefined,
    actor: AuthenticatedUser,
    meta: RequestMeta
  ) {
    const existing = await TimeEntry.findById(id);
    if (!existing) throw new ApiError(404, 'Time entry not found');

    existing.approvalStatus = status;
    existing.approvedBy = new Types.ObjectId(actor.userId);
    existing.approvedAt = new Date();
    existing.rejectionReason = status === 'rejected' ? (reason?.trim() ?? '') : '';
    existing.editHistory.unshift({
      action: status,
      reason: reason?.trim() ?? '',
      changedBy: new Types.ObjectId(actor.userId),
      changedAt: new Date(),
    });

    await existing.save();

    await auditLogRepository.create({
      actorUserId: actor.userId as unknown as never,
      action: `time_entry.${status}`,
      entityType: 'TimeEntry',
      entityId: id as unknown as never,
      metadata: { reason: reason ?? '' },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return timeEntryRepository.findById(id, { populate: POPULATE_ENTRY });
  }

  async listEntries(
    actor: AuthenticatedUser,
    pagination: PaginationOptions,
    filters: {
      scope?: 'mine' | 'team';
      employeeId?: string;
      projectId?: string;
      taskId?: string;
      billable?: boolean;
      approvalStatus?: string;
      dateFrom?: string;
      dateTo?: string;
    } = {}
  ) {
    const query: Record<string, unknown> = {};
    const canViewTeam =
      accessService.hasPermission(actor, PERMISSIONS.TIME_ENTRY_READ_TEAM) ||
      accessService.hasPermission(actor, PERMISSIONS.TIME_ENTRY_APPROVE);

    if (filters.scope === 'team' && canViewTeam) {
      if (filters.employeeId) query.employeeId = new Types.ObjectId(filters.employeeId);
    } else {
      const empId = await accessService.resolveEmployeeId(actor);
      if (!empId) query._id = { $in: [] };
      else query.employeeId = new Types.ObjectId(empId);
    }

    if (filters.projectId) query.projectId = new Types.ObjectId(filters.projectId);
    if (filters.taskId) query.taskId = new Types.ObjectId(filters.taskId);
    if (filters.billable !== undefined) query.billable = filters.billable;
    if (filters.approvalStatus) query.approvalStatus = filters.approvalStatus;
    if (filters.dateFrom || filters.dateTo) {
      const range: Record<string, string> = {};
      if (filters.dateFrom) range.$gte = filters.dateFrom;
      if (filters.dateTo) range.$lte = filters.dateTo;
      query.dateKey = range;
    }
    if (pagination.search) {
      query.description = { $regex: escapeRegex(pagination.search), $options: 'i' };
    }

    return timeEntryRepository.findPaginated(query, pagination, {
      populate: POPULATE_ENTRY,
    });
  }

  async getSummary(actor: AuthenticatedUser, scope: 'mine' | 'team' = 'mine') {
    const todayKey = getOrgDateKey(new Date());
    const weekStartKey = shiftDateKey(todayKey, -6);
    const monthStartKey = `${todayKey.slice(0, 7)}-01`;

    const match: Record<string, unknown> = {
      dateKey: { $gte: monthStartKey < weekStartKey ? monthStartKey : weekStartKey },
    };

    const canViewTeam =
      accessService.hasPermission(actor, PERMISSIONS.TIME_ENTRY_READ_TEAM) ||
      accessService.hasPermission(actor, PERMISSIONS.TIME_ENTRY_APPROVE);

    if (scope !== 'team' || !canViewTeam) {
      const empId = await accessService.resolveEmployeeId(actor);
      if (!empId) {
        return {
          todayMinutes: 0,
          weeklyMinutes: 0,
          monthlyMinutes: 0,
          billableMinutes: 0,
          nonBillableMinutes: 0,
          byProject: [],
        };
      }
      match.employeeId = new Types.ObjectId(empId);
    }

    const entries = await TimeEntry.find(match)
      .populate('projectId', 'name code')
      .select('dateKey durationMinutes billable projectId')
      .lean();

    let todayMinutes = 0;
    let weeklyMinutes = 0;
    let monthlyMinutes = 0;
    let billableMinutes = 0;
    let nonBillableMinutes = 0;
    const projectMap = new Map<string, { projectId: string; name: string; code: string; minutes: number; billableMinutes: number }>();

    for (const e of entries) {
      const mins = e.durationMinutes ?? 0;
      if (e.dateKey === todayKey) todayMinutes += mins;
      if (e.dateKey >= weekStartKey) weeklyMinutes += mins;
      if (e.dateKey >= monthStartKey) {
        monthlyMinutes += mins;
        if (e.billable) billableMinutes += mins;
        else nonBillableMinutes += mins;

        const proj = e.projectId as unknown as { _id?: unknown; name?: string; code?: string } | null;
        const pid = String(proj?._id ?? e.projectId);
        const cur = projectMap.get(pid) ?? {
          projectId: pid,
          name: proj?.name ?? 'Project',
          code: proj?.code ?? '',
          minutes: 0,
          billableMinutes: 0,
        };
        cur.minutes += mins;
        if (e.billable) cur.billableMinutes += mins;
        projectMap.set(pid, cur);
      }
    }

    return {
      todayMinutes,
      weeklyMinutes,
      monthlyMinutes,
      billableMinutes,
      nonBillableMinutes,
      byProject: Array.from(projectMap.values()).sort((a, b) => b.minutes - a.minutes),
    };
  }
}

export const timeTrackingService = new TimeTrackingService();
