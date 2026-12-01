import { Types } from 'mongoose';
import { PERMISSIONS } from '../config/permissions.js';
import { Employee, Project, ProjectAssignment } from '../models/index.js';
import { ProjectAssignmentStatus } from '../models/ProjectAssignment.model.js';
import { auditLogRepository } from '../repositories/auditLog.repository.js';
import { projectAssignmentRepository } from '../repositories/projectAssignment.repository.js';
import { AuthenticatedUser } from '../types/auth.types.js';
import { PaginationOptions } from '../types/pagination.types.js';
import { ApiError } from '../utils/ApiError.js';
import { escapeRegex } from '../utils/regex.js';
import { accessService } from './access.service.js';
import { RequestMeta } from './auth.service.js';
import { settingsService, WorkingDayConfig } from './settings.service.js';

export type UtilizationStatus = 'over_allocated' | 'optimal' | 'under_utilized' | 'unallocated';

export const computeWeeklyScheduleHours = (schedule: WorkingDayConfig[]): number => {
  return schedule.reduce((sum, day) => {
    if (day.status === 'weekly_off') return sum;
    return sum + (day.workingHours || 0);
  }, 0);
};

export const classifyUtilization = (totalAllocationPct: number): UtilizationStatus => {
  if (totalAllocationPct <= 0) return 'unallocated';
  if (totalAllocationPct > 100) return 'over_allocated';
  if (totalAllocationPct >= 70) return 'optimal';
  return 'under_utilized';
};

const POPULATE_ASSIGNMENT = [
  { path: 'projectId', select: 'name code status priority startDate endDate' },
  { path: 'employeeId', select: 'firstName lastName employeeCode email designation departmentId' },
  { path: 'assignedBy', select: 'firstName lastName email' },
];

export class ProjectAssignmentService {
  private canManageAllAssignments(actor: AuthenticatedUser): boolean {
    return (
      accessService.hasPermission(actor, PERMISSIONS.PROJECT_ASSIGNMENT_MANAGE) ||
      accessService.canViewAllProjects(actor)
    );
  }

  async listAssignments(
    actor: AuthenticatedUser,
    pagination: PaginationOptions,
    filters: {
      projectId?: string;
      employeeId?: string;
      status?: ProjectAssignmentStatus;
      upcomingDeadlineDays?: number;
    } = {}
  ) {
    const query: Record<string, unknown> = {};
    if (filters.projectId) query.projectId = new Types.ObjectId(filters.projectId);
    if (filters.employeeId) query.employeeId = new Types.ObjectId(filters.employeeId);
    if (filters.status) query.status = filters.status;

    if (filters.upcomingDeadlineDays) {
      const now = new Date();
      const until = new Date(now.getTime() + filters.upcomingDeadlineDays * 24 * 60 * 60 * 1000);
      query.expectedEndDate = { $gte: now, $lte: until };
      if (!filters.status) {
        query.status = { $in: ['active', 'planned'] };
      }
    }

    if (!this.canManageAllAssignments(actor)) {
      const empId = await accessService.resolveEmployeeId(actor);
      if (!empId) {
        query._id = { $in: [] };
      } else {
        query.employeeId = new Types.ObjectId(empId);
      }
    }

    if (pagination.search) {
      const rx = escapeRegex(pagination.search);
      const [matchingProjects, matchingEmployees] = await Promise.all([
        Project.find({ $or: [{ name: { $regex: rx, $options: 'i' } }, { code: { $regex: rx, $options: 'i' } }] }, { _id: 1 }).lean(),
        Employee.find(
          {
            $or: [
              { firstName: { $regex: rx, $options: 'i' } },
              { lastName: { $regex: rx, $options: 'i' } },
              { employeeCode: { $regex: rx, $options: 'i' } },
            ],
          },
          { _id: 1 }
        ).lean(),
      ]);
      query.$or = [
        { assignedRole: { $regex: rx, $options: 'i' } },
        { projectId: { $in: matchingProjects.map((p) => p._id) } },
        { employeeId: { $in: matchingEmployees.map((e) => e._id) } },
      ];
    }

    return projectAssignmentRepository.findPaginated(query, pagination, {
      populate: POPULATE_ASSIGNMENT,
    });
  }

  async getEmployeeAllocationSummary(employeeId: string, excludeAssignmentId?: string) {
    const match: Record<string, unknown> = {
      employeeId: new Types.ObjectId(employeeId),
      status: 'active',
    };
    if (excludeAssignmentId) {
      match._id = { $ne: new Types.ObjectId(excludeAssignmentId) };
    }

    const activeAssignments = await ProjectAssignment.find(match)
      .populate('projectId', 'name code status')
      .lean()
      .exec();

    const totalAllocationPercentage = activeAssignments.reduce(
      (sum, a) => sum + (a.allocationPercentage ?? 0),
      0
    );
    const schedule = await settingsService.getWorkingDaysSchedule();
    const weeklyCapacityHours = computeWeeklyScheduleHours(schedule);

    return {
      employeeId,
      totalAllocationPercentage,
      availableCapacityPercentage: Math.max(0, 100 - totalAllocationPercentage),
      weeklyCapacityHours,
      assignedWeeklyHours: Math.round(((weeklyCapacityHours * totalAllocationPercentage) / 100) * 10) / 10,
      utilizationStatus: classifyUtilization(totalAllocationPercentage),
      activeAssignmentsCount: activeAssignments.length,
    };
  }

  async createAssignment(
    input: {
      projectId: string;
      employeeId: string;
      assignedRole: string;
      startDate: Date;
      expectedEndDate?: Date | null;
      allocationPercentage: number;
      estimatedWorkingHours?: number;
      responsibilities?: string;
      status?: ProjectAssignmentStatus;
      allowOverAllocation?: boolean;
    },
    actor: AuthenticatedUser,
    meta: RequestMeta
  ) {
    const [project, employee] = await Promise.all([
      Project.findById(input.projectId),
      Employee.findById(input.employeeId, { _id: 1, firstName: 1, lastName: 1, employmentStatus: 1 }).lean(),
    ]);
    if (!project) throw new ApiError(404, 'Project not found');
    if (!employee) throw new ApiError(404, 'Employee not found');

    if (!accessService.canViewAllProjects(actor)) {
      const actorEmpId = await accessService.resolveEmployeeId(actor);
      const relation = accessService.getProjectRelation(project as never, actorEmpId);
      if (!relation.isManager && !relation.isTeamLeader && !accessService.hasPermission(actor, PERMISSIONS.PROJECT_ASSIGNMENT_MANAGE)) {
        throw new ApiError(403, 'You do not have permission to assign resources to this project');
      }
    }

    const dup = await ProjectAssignment.exists({
      projectId: new Types.ObjectId(input.projectId),
      employeeId: new Types.ObjectId(input.employeeId),
      status: { $in: ['active', 'planned'] },
    });
    if (dup) {
      throw new ApiError(
        409,
        'This employee already has an active or planned assignment on this project'
      );
    }

    const currentSummary = await this.getEmployeeAllocationSummary(input.employeeId);
    const projectedAllocation =
      (input.status ?? 'active') === 'active'
        ? currentSummary.totalAllocationPercentage + input.allocationPercentage
        : currentSummary.totalAllocationPercentage;

    if (projectedAllocation > 100 && input.allowOverAllocation === false) {
      throw new ApiError(
        400,
        `Assigning ${input.allocationPercentage}% would over-allocate employee (${projectedAllocation}% total)`
      );
    }

    const created = await projectAssignmentRepository.create({
      projectId: new Types.ObjectId(input.projectId) as unknown as never,
      employeeId: new Types.ObjectId(input.employeeId) as unknown as never,
      assignedRole: input.assignedRole.trim(),
      startDate: input.startDate,
      expectedEndDate: input.expectedEndDate ?? undefined,
      allocationPercentage: input.allocationPercentage,
      estimatedWorkingHours: input.estimatedWorkingHours,
      responsibilities: input.responsibilities?.trim() ?? '',
      status: input.status ?? 'active',
      assignedBy: new Types.ObjectId(actor.userId) as unknown as never,
      history: [
        {
          action: 'created',
          newAllocation: input.allocationPercentage,
          newStatus: input.status ?? 'active',
          note: `Assigned as ${input.assignedRole.trim()}`,
          changedBy: new Types.ObjectId(actor.userId),
          changedAt: new Date(),
        },
      ],
    });

    // Keep Project.memberIds in sync if not already manager/TL/member
    const empIdStr = String(input.employeeId);
    const isAlreadyParticipant =
      String(project.managerId) === empIdStr ||
      String(project.teamLeaderId ?? '') === empIdStr ||
      (project.memberIds ?? []).some((m) => String(m) === empIdStr);
    if (!isAlreadyParticipant) {
      await Project.updateOne(
        { _id: project._id },
        { $addToSet: { memberIds: new Types.ObjectId(input.employeeId) } }
      );
    }

    await auditLogRepository.create({
      actorUserId: actor.userId as unknown as never,
      action: 'project.assignment_create',
      entityType: 'ProjectAssignment',
      entityId: created._id as never,
      metadata: {
        projectId: input.projectId,
        employeeId: input.employeeId,
        assignedRole: input.assignedRole,
        allocationPercentage: input.allocationPercentage,
        projectedAllocation,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    const populated = await projectAssignmentRepository.findById(String(created._id), {
      populate: POPULATE_ASSIGNMENT,
    });

    return {
      assignment: populated,
      overAllocationWarning:
        projectedAllocation > 100
          ? `Employee is now allocated at ${projectedAllocation}% (exceeds 100% capacity)`
          : null,
    };
  }

  async updateAssignment(
    id: string,
    input: {
      assignedRole?: string;
      startDate?: Date;
      expectedEndDate?: Date | null;
      actualEndDate?: Date | null;
      allocationPercentage?: number;
      estimatedWorkingHours?: number;
      responsibilities?: string;
      status?: ProjectAssignmentStatus;
      note?: string;
      allowOverAllocation?: boolean;
    },
    actor: AuthenticatedUser,
    meta: RequestMeta
  ) {
    const existing = await ProjectAssignment.findById(id);
    if (!existing) throw new ApiError(404, 'Project assignment not found');

    const effectiveStart = input.startDate ?? existing.startDate;
    const effectiveEnd =
      input.expectedEndDate !== undefined ? input.expectedEndDate : existing.expectedEndDate;
    if (effectiveEnd && effectiveEnd < effectiveStart) {
      throw new ApiError(400, 'Expected end date cannot be earlier than start date');
    }

    const nextStatus = input.status ?? existing.status;
    const nextAllocation = input.allocationPercentage ?? existing.allocationPercentage;

    const currentSummary = await this.getEmployeeAllocationSummary(String(existing.employeeId), id);
    const projectedAllocation =
      nextStatus === 'active'
        ? currentSummary.totalAllocationPercentage + nextAllocation
        : currentSummary.totalAllocationPercentage;

    if (projectedAllocation > 100 && input.allowOverAllocation === false) {
      throw new ApiError(
        400,
        `Updating allocation to ${nextAllocation}% would over-allocate employee (${projectedAllocation}% total)`
      );
    }

    const previousAllocation = existing.allocationPercentage;
    const previousStatus = existing.status;

    if (input.assignedRole !== undefined) existing.assignedRole = input.assignedRole.trim();
    if (input.startDate !== undefined) existing.startDate = input.startDate;
    if (input.expectedEndDate !== undefined) {
      existing.expectedEndDate = input.expectedEndDate ?? undefined;
    }
    if (input.actualEndDate !== undefined) {
      existing.actualEndDate = input.actualEndDate ?? undefined;
    } else if (
      (nextStatus === 'completed' || nextStatus === 'cancelled') &&
      previousStatus !== nextStatus
    ) {
      existing.actualEndDate = new Date();
    }
    if (input.allocationPercentage !== undefined) {
      existing.allocationPercentage = input.allocationPercentage;
    }
    if (input.estimatedWorkingHours !== undefined) {
      existing.estimatedWorkingHours = input.estimatedWorkingHours;
    }
    if (input.responsibilities !== undefined) {
      existing.responsibilities = input.responsibilities.trim();
    }
    existing.status = nextStatus;

    existing.history.unshift({
      action: previousStatus !== nextStatus ? 'status_changed' : 'updated',
      previousAllocation,
      newAllocation: nextAllocation,
      previousStatus,
      newStatus: nextStatus,
      note: input.note?.trim() ?? '',
      changedBy: new Types.ObjectId(actor.userId),
      changedAt: new Date(),
    });

    await existing.save();

    await auditLogRepository.create({
      actorUserId: actor.userId as unknown as never,
      action: 'project.assignment_update',
      entityType: 'ProjectAssignment',
      entityId: id as unknown as never,
      metadata: {
        previousAllocation,
        newAllocation: nextAllocation,
        previousStatus,
        newStatus: nextStatus,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    const populated = await projectAssignmentRepository.findById(id, {
      populate: POPULATE_ASSIGNMENT,
    });

    return {
      assignment: populated,
      overAllocationWarning:
        projectedAllocation > 100
          ? `Employee is now allocated at ${projectedAllocation}% (exceeds 100% capacity)`
          : null,
    };
  }

  async getAssignmentById(id: string, actor: AuthenticatedUser) {
    const doc = await projectAssignmentRepository.findById(id, {
      populate: [
        ...POPULATE_ASSIGNMENT,
        { path: 'history.changedBy', select: 'firstName lastName email' },
      ],
    });
    if (!doc) throw new ApiError(404, 'Project assignment not found');
    if (!this.canManageAllAssignments(actor)) {
      const empId = await accessService.resolveEmployeeId(actor);
      const docEmpId = String(
        (doc.employeeId as unknown as { _id?: unknown })?._id ?? doc.employeeId
      );
      if (!empId || docEmpId !== empId) {
        throw new ApiError(403, 'Access denied');
      }
    }
    return doc;
  }

  async getResourceCapacityOverview(
    actor: AuthenticatedUser,
    filters: {
      departmentId?: string;
      utilizationStatus?: UtilizationStatus;
      search?: string;
    } = {}
  ) {
    const empFilter: Record<string, unknown> = { employmentStatus: 'active' };
    if (filters.departmentId) {
      empFilter.departmentId = new Types.ObjectId(filters.departmentId);
    }
    if (!this.canManageAllAssignments(actor)) {
      const empId = await accessService.resolveEmployeeId(actor);
      if (!empId) return { weeklyCapacityHours: 0, employees: [] };
      empFilter._id = new Types.ObjectId(empId);
    }
    if (filters.search) {
      const rx = escapeRegex(filters.search);
      empFilter.$or = [
        { firstName: { $regex: rx, $options: 'i' } },
        { lastName: { $regex: rx, $options: 'i' } },
        { employeeCode: { $regex: rx, $options: 'i' } },
      ];
    }

    const [schedule, employees, activeAssignments] = await Promise.all([
      settingsService.getWorkingDaysSchedule(),
      Employee.find(empFilter)
        .select('firstName lastName employeeCode designation departmentId')
        .populate('departmentId', 'name code')
        .sort({ firstName: 1 })
        .lean(),
      ProjectAssignment.find({ status: 'active' })
        .populate('projectId', 'name code status')
        .lean(),
    ]);

    const weeklyCapacityHours = computeWeeklyScheduleHours(schedule);

    const byEmployee = new Map<string, typeof activeAssignments>();
    for (const a of activeAssignments) {
      const key = String(a.employeeId);
      const list = byEmployee.get(key) ?? [];
      list.push(a);
      byEmployee.set(key, list);
    }

    let rows = employees.map((emp) => {
      const list = byEmployee.get(String(emp._id)) ?? [];
      const totalAllocationPercentage = list.reduce(
        (sum, a) => sum + (a.allocationPercentage ?? 0),
        0
      );
      const estimatedHoursTotal = list.reduce(
        (sum, a) => sum + (a.estimatedWorkingHours ?? 0),
        0
      );
      const utilizationStatus = classifyUtilization(totalAllocationPercentage);
      return {
        employee: emp,
        totalAllocationPercentage,
        availableCapacityPercentage: Math.max(0, 100 - totalAllocationPercentage),
        weeklyCapacityHours,
        assignedWeeklyHours:
          Math.round(((weeklyCapacityHours * totalAllocationPercentage) / 100) * 10) / 10,
        estimatedHoursTotal,
        utilizationStatus,
        activeProjects: list.map((a) => ({
          assignmentId: String(a._id),
          project: a.projectId,
          assignedRole: a.assignedRole,
          allocationPercentage: a.allocationPercentage,
          expectedEndDate: a.expectedEndDate,
        })),
      };
    });

    if (filters.utilizationStatus) {
      rows = rows.filter((r) => r.utilizationStatus === filters.utilizationStatus);
    }

    return {
      weeklyCapacityHours,
      summary: {
        totalEmployees: rows.length,
        overAllocated: rows.filter((r) => r.utilizationStatus === 'over_allocated').length,
        optimal: rows.filter((r) => r.utilizationStatus === 'optimal').length,
        underUtilized: rows.filter((r) => r.utilizationStatus === 'under_utilized').length,
        unallocated: rows.filter((r) => r.utilizationStatus === 'unallocated').length,
      },
      employees: rows,
    };
  }
}

export const projectAssignmentService = new ProjectAssignmentService();
