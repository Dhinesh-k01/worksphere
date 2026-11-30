import { auditLogRepository } from '../repositories/auditLog.repository.js';
import { departmentRepository } from '../repositories/department.repository.js';
import { employeeRepository } from '../repositories/employee.repository.js';
import { projectRepository } from '../repositories/project.repository.js';
import { AuthenticatedUser } from '../types/auth.types.js';
import { PaginationOptions } from '../types/pagination.types.js';
import { ApiError } from '../utils/ApiError.js';
import { escapeRegex } from '../utils/regex.js';
import { accessService } from './access.service.js';
import { RequestMeta } from './auth.service.js';
import { cacheService } from './cache.service.js';

export class ProjectService {
  private async validateProjectReferences(input: {
    managerId?: string;
    teamLeaderId?: string | null;
    memberIds?: string[];
    departmentId?: string | null;
    startDate?: Date;
    endDate?: Date | null;
  }) {
    if (input.startDate && input.endDate && input.endDate < input.startDate) {
      throw new ApiError(400, 'Project end date cannot be earlier than start date');
    }

    if (input.managerId) {
      const manager = await employeeRepository.findById(input.managerId);
      if (!manager) {
        throw new ApiError(400, 'Referenced project manager does not exist');
      }
    }

    if (input.teamLeaderId) {
      const lead = await employeeRepository.findById(input.teamLeaderId);
      if (!lead) {
        throw new ApiError(400, 'Referenced team leader does not exist');
      }
    }

    if (input.departmentId) {
      const dept = await departmentRepository.findById(input.departmentId);
      if (!dept || !dept.isActive) {
        throw new ApiError(400, 'Referenced department does not exist or is inactive');
      }
    }

    if (input.memberIds && input.memberIds.length > 0) {
      const uniqueIds = Array.from(new Set(input.memberIds));
      const count = await employeeRepository.count({
        _id: { $in: uniqueIds as unknown as never[] },
      });
      if (count !== uniqueIds.length) {
        throw new ApiError(400, 'One or more project member IDs are invalid');
      }
    }
  }

  async listProjects(
    user: AuthenticatedUser,
    pagination: PaginationOptions,
    filters: {
      status?: string;
      priority?: string;
      managerId?: string;
      startDateFrom?: string;
      startDateTo?: string;
      endDateFrom?: string;
      endDateTo?: string;
    }
  ) {
    const query: Record<string, unknown> = {};
    if (filters.status) query.status = filters.status;
    if (filters.priority) query.priority = filters.priority;
    if (filters.managerId) query.managerId = filters.managerId;
    if (filters.startDateFrom || filters.startDateTo) {
      const startRange: Record<string, Date> = {};
      if (filters.startDateFrom) startRange.$gte = new Date(filters.startDateFrom);
      if (filters.startDateTo) startRange.$lte = new Date(filters.startDateTo);
      query.startDate = startRange;
    }
    if (filters.endDateFrom || filters.endDateTo) {
      const endRange: Record<string, Date> = {};
      if (filters.endDateFrom) endRange.$gte = new Date(filters.endDateFrom);
      if (filters.endDateTo) endRange.$lte = new Date(filters.endDateTo);
      query.endDate = endRange;
    }
    const and: Record<string, unknown>[] = [];
    if (pagination.search) {
      const pattern = escapeRegex(pagination.search);
      and.push({
        $or: [
          { name: { $regex: pattern, $options: 'i' } },
          { code: { $regex: pattern, $options: 'i' } },
        ],
      });
    }
    // Only participants (manager, team leader, members) see a project unless
    // the user holds project.view_all.
    if (!accessService.canViewAllProjects(user)) {
      const employeeId = await accessService.resolveEmployeeId(user);
      and.push(employeeId ? accessService.participantProjectFilter(employeeId) : { _id: { $in: [] } });
    }
    if (and.length > 0) query.$and = and;
    return projectRepository.findPaginatedWithRelations(query, pagination);
  }

  async getProjectById(user: AuthenticatedUser, id: string) {
    const project = await projectRepository.findByIdWithRelations(id);
    if (!project || !(await accessService.canAccessProject(user, project as never))) {
      throw new ApiError(404, 'Project not found');
    }
    return project;
  }

  async createProject(
    input: {
      name: string;
      code: string;
      description?: string;
      managerId: string;
      teamLeaderId?: string | null;
      memberIds: string[];
      departmentId?: string | null;
      startDate: Date;
      endDate?: Date | null;
      budget?: number;
      priority: 'low' | 'medium' | 'high' | 'critical';
      status: 'planning' | 'active' | 'on_hold' | 'completed' | 'cancelled';
      progress: number;
    },
    actorUserId: string,
    meta: RequestMeta
  ) {
    const duplicate = await projectRepository.exists({ code: input.code });
    if (duplicate) {
      throw new ApiError(409, `Project code "${input.code}" already exists`);
    }

    await this.validateProjectReferences(input);

    const created = await projectRepository.create({
      name: input.name,
      code: input.code,
      description: input.description ?? '',
      managerId: input.managerId as unknown as never,
      teamLeaderId: input.teamLeaderId ? (input.teamLeaderId as unknown as never) : undefined,
      memberIds: Array.from(new Set(input.memberIds)) as unknown as never[],
      departmentId: input.departmentId
        ? (input.departmentId as unknown as never)
        : undefined,
      startDate: input.startDate,
      endDate: input.endDate ?? undefined,
      budget: input.budget,
      priority: input.priority,
      status: input.status,
      progress: input.status === 'completed' ? 100 : input.progress,
    });

    await auditLogRepository.create({
      actorUserId: actorUserId as unknown as never,
      action: 'project.create',
      entityType: 'Project',
      entityId: created._id as never,
      metadata: { code: input.code, name: input.name },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    await cacheService.invalidatePattern('ws:dashboard:*');
    return projectRepository.findByIdWithRelations(String(created._id));
  }

  async updateProject(
    id: string,
    input: Record<string, unknown>,
    actor: AuthenticatedUser,
    meta: RequestMeta
  ) {
    const actorUserId = actor.userId;
    const existing = await projectRepository.findById(id);
    if (!existing || !(await accessService.canAccessProject(actor, existing as never))) {
      throw new ApiError(404, 'Project not found');
    }
    if (!accessService.canViewAllProjects(actor)) {
      const employeeId = await accessService.resolveEmployeeId(actor);
      const relation = accessService.getProjectRelation(existing as never, employeeId);
      if (!relation.isManager && !relation.isTeamLeader) {
        throw new ApiError(403, 'Only the project manager or team leader can update this project');
      }
    }

    const effectiveStart =
      (input.startDate as Date | undefined) ?? (existing.startDate as Date);
    const effectiveEnd =
      input.endDate !== undefined
        ? (input.endDate as Date | null)
        : (existing.endDate as Date | undefined);

    await this.validateProjectReferences({
      managerId: input.managerId as string | undefined,
      teamLeaderId: input.teamLeaderId as string | null | undefined,
      memberIds: input.memberIds as string[] | undefined,
      departmentId: input.departmentId as string | null | undefined,
      startDate: effectiveStart,
      endDate: effectiveEnd,
    });

    const updatePayload: Record<string, unknown> = { ...input };
    if (Array.isArray(input.memberIds)) {
      updatePayload.memberIds = Array.from(new Set(input.memberIds));
    }
    if (input.teamLeaderId === null) {
      delete updatePayload.teamLeaderId;
    }
    if (input.status === 'completed' && input.progress === undefined) {
      updatePayload.progress = 100;
    }

    await projectRepository.updateById(id, {
      $set: updatePayload,
      ...(input.teamLeaderId === null ? { $unset: { teamLeaderId: 1 } } : {}),
    });

    await auditLogRepository.create({
      actorUserId: actorUserId as unknown as never,
      action: 'project.update',
      entityType: 'Project',
      entityId: id as unknown as never,
      metadata: updatePayload,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    await cacheService.invalidatePattern('ws:dashboard:*');
    return projectRepository.findByIdWithRelations(id);
  }

  async addAttachment(
    id: string,
    attachment: { name: string; url: string; mimeType: string; sizeBytes?: number },
    actorUserId: string,
    meta: RequestMeta
  ) {
    const existing = await projectRepository.findById(id);
    if (!existing) {
      throw new ApiError(404, 'Project not found');
    }

    const updated = await projectRepository.updateById(id, {
      $push: {
        attachments: {
          ...attachment,
          uploadedBy: actorUserId,
          uploadedAt: new Date(),
        },
      },
    });

    await auditLogRepository.create({
      actorUserId: actorUserId as unknown as never,
      action: 'project.attachment_add',
      entityType: 'Project',
      entityId: id as unknown as never,
      metadata: { attachmentName: attachment.name },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return updated;
  }
}

export const projectService = new ProjectService();
