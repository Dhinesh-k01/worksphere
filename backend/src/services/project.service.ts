import { Types } from 'mongoose';
import { Client, Conversation, ConversationMember, Employee, ProjectMilestone, Task } from '../models/index.js';
import { auditLogRepository } from '../repositories/auditLog.repository.js';
import { departmentRepository } from '../repositories/department.repository.js';
import { employeeRepository } from '../repositories/employee.repository.js';
import { projectRepository } from '../repositories/project.repository.js';
import {
  emitToConversation,
  emitToProject,
  emitToUsers,
  removeUserFromConversationRoom,
} from '../sockets/socket.js';
import { AuthenticatedUser } from '../types/auth.types.js';
import { PaginationOptions } from '../types/pagination.types.js';
import { ApiError } from '../utils/ApiError.js';
import { escapeRegex } from '../utils/regex.js';
import { accessService, toIdString } from './access.service.js';
import { RequestMeta } from './auth.service.js';
import { cacheService } from './cache.service.js';
import { chatService } from './chat.service.js';
import { notificationService } from './notification.service.js';

export class ProjectService {
  private async validateProjectReferences(input: {
    clientId?: string | null;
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

    if (input.clientId) {
      const client = await Client.findById(input.clientId, { _id: 1, isActive: 1 }).lean();
      if (!client) {
        throw new ApiError(400, 'Referenced client does not exist');
      }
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
      delayed?: string;
      priority?: string;
      managerId?: string;
      clientId?: string;
      startDateFrom?: string;
      startDateTo?: string;
      endDateFrom?: string;
      endDateTo?: string;
    }
  ) {
    const query: Record<string, unknown> = {};
    if (filters.delayed === 'true') {
      query.status = { $in: ['planning', 'not_started', 'active'] };
      query.endDate = { $lt: new Date() };
    } else if (filters.status) {
      query.status = filters.status;
    }
    if (filters.priority) query.priority = filters.priority;
    if (filters.managerId) query.managerId = filters.managerId;
    if (filters.clientId) query.clientId = filters.clientId;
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
      clientId?: string | null;
      managerId: string;
      teamLeaderId?: string | null;
      memberIds: string[];
      departmentId?: string | null;
      startDate: Date;
      endDate?: Date | null;
      actualCompletionDate?: Date | null;
      budget?: number;
      estimatedHours?: number;
      technologyCategory?: string;
      repositoryUrl?: string;
      excludeCancelledInProgress?: boolean;
      autoCompleteOn100?: boolean;
      priority: 'low' | 'medium' | 'high' | 'critical';
      status: 'planning' | 'not_started' | 'active' | 'on_hold' | 'completed' | 'cancelled';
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
      clientId: input.clientId ? (input.clientId as unknown as never) : null,
      managerId: input.managerId as unknown as never,
      teamLeaderId: input.teamLeaderId ? (input.teamLeaderId as unknown as never) : undefined,
      memberIds: Array.from(new Set(input.memberIds)) as unknown as never[],
      departmentId: input.departmentId
        ? (input.departmentId as unknown as never)
        : undefined,
      startDate: input.startDate,
      endDate: input.endDate ?? undefined,
      actualCompletionDate:
        input.actualCompletionDate ?? (input.status === 'completed' ? new Date() : undefined),
      budget: input.budget,
      estimatedHours: input.estimatedHours,
      technologyCategory: input.technologyCategory ?? '',
      repositoryUrl: input.repositoryUrl ?? '',
      excludeCancelledInProgress: input.excludeCancelledInProgress ?? true,
      autoCompleteOn100: input.autoCompleteOn100 ?? false,
      priority: input.priority,
      status: input.status,
      progress: 0,
      completedTaskCount: 0,
      totalTaskCount: 0,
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
      clientId: input.clientId as string | null | undefined,
      managerId: input.managerId as string | undefined,
      teamLeaderId: input.teamLeaderId as string | null | undefined,
      memberIds: input.memberIds as string[] | undefined,
      departmentId: input.departmentId as string | null | undefined,
      startDate: effectiveStart,
      endDate: effectiveEnd,
    });

    const updatePayload: Record<string, unknown> = { ...input };
    // Progress is automatically derived from task completion; ignore manual overrides.
    delete updatePayload.progress;
    if (Array.isArray(input.memberIds)) {
      updatePayload.memberIds = Array.from(new Set(input.memberIds));
    }
    if (input.teamLeaderId === null) {
      delete updatePayload.teamLeaderId;
    }
    if (input.status === 'completed' && existing.status !== 'completed' && !input.actualCompletionDate) {
      updatePayload.actualCompletionDate = new Date();
    } else if (input.status && input.status !== 'completed' && existing.status === 'completed') {
      updatePayload.actualCompletionDate = null;
    }

    await projectRepository.updateById(id, {
      $set: updatePayload,
      ...(input.teamLeaderId === null ? { $unset: { teamLeaderId: 1 } } : {}),
    });

    if (
      input.excludeCancelledInProgress !== undefined &&
      input.excludeCancelledInProgress !== existing.excludeCancelledInProgress
    ) {
      const { projectProgressService } = await import('./projectProgress.service.js');
      await projectProgressService.recalculate(id, { actorUserId });
    }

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

  async listEligibleMembers(
    projectId: string,
    actor: AuthenticatedUser,
    search?: string
  ) {
    const existing = await projectRepository.findById(projectId);
    if (!existing || !(await accessService.canAccessProject(actor, existing as never))) {
      throw new ApiError(404, 'Project not found');
    }
    if (!(await accessService.canManageProjectMembers(actor, existing as never))) {
      throw new ApiError(403, 'You do not have permission to manage project members');
    }

    const currentIds = accessService
      .getProjectParticipantEmployeeIds(existing as never)
      .map((id) => new Types.ObjectId(id));

    const filter: Record<string, unknown> = {
      _id: { $nin: currentIds },
      employmentStatus: { $ne: 'terminated' },
    };
    if (search && search.trim()) {
      const pattern = escapeRegex(search.trim());
      filter.$or = [
        { firstName: { $regex: pattern, $options: 'i' } },
        { lastName: { $regex: pattern, $options: 'i' } },
        { employeeCode: { $regex: pattern, $options: 'i' } },
        { email: { $regex: pattern, $options: 'i' } },
      ];
    }

    return Employee.find(filter)
      .select('firstName lastName employeeCode email designation profilePhotoUrl departmentId')
      .populate({ path: 'departmentId', select: 'name' })
      .sort({ firstName: 1, lastName: 1 })
      .limit(30)
      .lean();
  }

  async addMembers(
    projectId: string,
    employeeIds: string[],
    actor: AuthenticatedUser,
    meta: RequestMeta
  ) {
    const existing = await projectRepository.findById(projectId);
    if (!existing || !(await accessService.canAccessProject(actor, existing as never))) {
      throw new ApiError(404, 'Project not found');
    }
    if (!(await accessService.canManageProjectMembers(actor, existing as never))) {
      throw new ApiError(403, 'Only authorized project managers or team leaders can add members');
    }

    const uniqueIds = Array.from(new Set(employeeIds));
    const foundEmployees = await Employee.find(
      { _id: { $in: uniqueIds.map((id) => new Types.ObjectId(id)) } },
      { _id: 1, firstName: 1, lastName: 1 }
    ).lean();
    if (foundEmployees.length !== uniqueIds.length) {
      throw new ApiError(400, 'One or more employee IDs are invalid');
    }

    const currentMemberIds = new Set(
      ((existing.memberIds as unknown[] | undefined) ?? []).map((m) => toIdString(m as never))
    );
    const managerId = toIdString(existing.managerId as never);
    const leaderId = toIdString(existing.teamLeaderId as never);
    const newlyAdded = uniqueIds.filter(
      (id) => !currentMemberIds.has(id) && id !== managerId && id !== leaderId
    );

    if (newlyAdded.length === 0) {
      return projectRepository.findByIdWithRelations(projectId);
    }

    await projectRepository.updateById(projectId, {
      $addToSet: { memberIds: { $each: newlyAdded.map((id) => new Types.ObjectId(id)) } },
    });

    await auditLogRepository.create({
      actorUserId: actor.userId as unknown as never,
      action: 'project.member_add',
      entityType: 'Project',
      entityId: projectId as unknown as never,
      metadata: {
        addedEmployeeIds: newlyAdded,
        projectName: existing.name,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    const userMap = await accessService.employeeIdsToUserIds(newlyAdded);
    const recipientUserIds = Array.from(new Set(userMap.values())).filter(
      (uid) => uid !== actor.userId
    );
    await Promise.all(
      recipientUserIds.map((recipientUserId) =>
        notificationService.notifyUser({
          recipientUserId,
          title: 'Added to Project Team',
          message: `You have been added to project ${existing.name as string} (${existing.code as string}).`,
          type: 'project_assigned',
          entityType: 'Project',
          entityId: projectId,
          actionUrl: `/chat?projectId=${projectId}`,
          actionLabel: 'Open Project Chat',
        })
      )
    );

    const conv = await Conversation.findOne(
      { conversationType: 'project', projectId: new Types.ObjectId(projectId) },
      { _id: 1 }
    ).lean();
    const eventPayload = {
      projectId,
      conversationId: conv ? String(conv._id) : null,
      addedEmployeeIds: newlyAdded,
    };
    emitToProject(projectId, 'project:member:added', eventPayload);
    emitToProject(projectId, 'project:members:updated', eventPayload);
    if (conv) {
      for (const emp of foundEmployees) {
        if (!newlyAdded.includes(String(emp._id))) continue;
        const uid = userMap.get(String(emp._id));
        if (uid) {
          await ConversationMember.findOneAndUpdate(
            { conversationId: conv._id, userId: new Types.ObjectId(uid) },
            {
              $set: {
                membershipStatus: 'active',
                joinedAt: new Date(),
                addedBy: new Types.ObjectId(actor.userId),
              },
              $unset: { leftAt: 1, removedBy: 1 },
            },
            { upsert: true }
          );
        }
        const empName = `${emp.firstName} ${emp.lastName}`.trim();
        await chatService.createSystemMessage(
          String(conv._id),
          actor.userId,
          `${empName} was added to the group.`,
          {
            type: 'member_added',
            targetUserId: uid ? new Types.ObjectId(uid) : undefined,
            actorUserId: new Types.ObjectId(actor.userId),
          }
        );
      }
      emitToConversation(String(conv._id), 'project:member:added', eventPayload);
      emitToConversation(String(conv._id), 'project:members:updated', eventPayload);
      emitToConversation(String(conv._id), 'conversation:member:updated', eventPayload);
    }
    emitToUsers(recipientUserIds, 'conversation:member:updated', eventPayload);

    await cacheService.invalidatePattern('ws:dashboard:*');
    return projectRepository.findByIdWithRelations(projectId);
  }

  async removeMember(
    projectId: string,
    employeeId: string,
    actor: AuthenticatedUser,
    meta: RequestMeta
  ) {
    const existing = await projectRepository.findById(projectId);
    if (!existing || !(await accessService.canAccessProject(actor, existing as never))) {
      throw new ApiError(404, 'Project not found');
    }
    if (!(await accessService.canManageProjectMembers(actor, existing as never))) {
      throw new ApiError(403, 'Only authorized project managers or administrators can remove members');
    }

    if (
      toIdString(existing.managerId as never) === employeeId ||
      toIdString(existing.teamLeaderId as never) === employeeId
    ) {
      throw new ApiError(
        400,
        'Cannot remove the Project Manager or Team Leader directly. Reassign their role first.'
      );
    }

    const activeTasks = await Task.find(
      {
        projectId: new Types.ObjectId(projectId),
        assigneeId: new Types.ObjectId(employeeId),
        status: { $ne: 'completed' },
      },
      { title: 1 }
    ).lean();
    if (activeTasks.length > 0) {
      throw new ApiError(
        409,
        `Cannot remove this member because they have ${activeTasks.length} active assigned task(s) in this project. Reassign their tasks first.`
      );
    }

    await projectRepository.updateById(projectId, {
      $pull: { memberIds: new Types.ObjectId(employeeId) },
    });

    await auditLogRepository.create({
      actorUserId: actor.userId as unknown as never,
      action: 'project.member_remove',
      entityType: 'Project',
      entityId: projectId as unknown as never,
      metadata: {
        removedEmployeeId: employeeId,
        projectName: existing.name,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    const userMap = await accessService.employeeIdsToUserIds([employeeId]);
    const removedUserId = userMap.get(employeeId);

    const conv = await Conversation.findOne(
      { conversationType: 'project', projectId: new Types.ObjectId(projectId) },
      { _id: 1 }
    ).lean();
    const eventPayload = {
      projectId,
      conversationId: conv ? String(conv._id) : null,
      removedEmployeeId: employeeId,
    };
    emitToProject(projectId, 'project:member:removed', eventPayload);
    emitToProject(projectId, 'project:members:updated', eventPayload);
    if (conv) {
      if (removedUserId) {
        await ConversationMember.findOneAndUpdate(
          { conversationId: conv._id, userId: new Types.ObjectId(removedUserId) },
          {
            $set: {
              membershipStatus: 'removed',
              leftAt: new Date(),
              removedBy: new Types.ObjectId(actor.userId),
            },
          },
          { upsert: true }
        );
        removeUserFromConversationRoom(removedUserId, String(conv._id));
      }
      const removedEmp = await employeeRepository.findById(employeeId);
      const removedName = removedEmp
        ? `${removedEmp.firstName} ${removedEmp.lastName}`.trim()
        : 'A member';
      await chatService.createSystemMessage(
        String(conv._id),
        actor.userId,
        `${removedName} was removed from the group.`,
        {
          type: 'member_removed',
          targetUserId: removedUserId ? new Types.ObjectId(removedUserId) : undefined,
          actorUserId: new Types.ObjectId(actor.userId),
        }
      );
      emitToConversation(String(conv._id), 'project:member:removed', eventPayload);
      emitToConversation(String(conv._id), 'project:members:updated', eventPayload);
      emitToConversation(String(conv._id), 'conversation:member:updated', eventPayload);
    }
    if (removedUserId) {
      emitToUsers([removedUserId], 'conversation:member:updated', {
        ...eventPayload,
        revoked: true,
      });
    }

    await cacheService.invalidatePattern('ws:dashboard:*');
    return projectRepository.findByIdWithRelations(projectId);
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

  async listMilestones(projectId: string, actor: AuthenticatedUser) {
    const project = await projectRepository.findById(projectId);
    if (!project || !(await accessService.canAccessProject(actor, project as never))) {
      throw new ApiError(404, 'Project not found');
    }
    return ProjectMilestone.find({ projectId: new Types.ObjectId(projectId) })
      .sort({ order: 1, dueDate: 1 })
      .lean()
      .exec();
  }

  async createMilestone(
    projectId: string,
    input: {
      title: string;
      description?: string;
      dueDate: Date;
      status?: 'pending' | 'in_progress' | 'completed' | 'delayed';
      order?: number;
      clientVisible?: boolean;
    },
    actor: AuthenticatedUser,
    meta: RequestMeta
  ) {
    const project = await projectRepository.findById(projectId);
    if (!project || !(await accessService.canAccessProject(actor, project as never))) {
      throw new ApiError(404, 'Project not found');
    }
    if (!accessService.canViewAllProjects(actor)) {
      const employeeId = await accessService.resolveEmployeeId(actor);
      const relation = accessService.getProjectRelation(project as never, employeeId);
      if (!relation.isManager && !relation.isTeamLeader) {
        throw new ApiError(403, 'Only project managers or team leaders can manage milestones');
      }
    }

    const created = await ProjectMilestone.create({
      projectId: new Types.ObjectId(projectId),
      title: input.title.trim(),
      description: input.description?.trim() ?? '',
      dueDate: input.dueDate,
      status: input.status ?? 'pending',
      completedAt: input.status === 'completed' ? new Date() : undefined,
      order: input.order ?? 0,
      clientVisible: input.clientVisible ?? true,
      createdBy: new Types.ObjectId(actor.userId),
    });

    await auditLogRepository.create({
      actorUserId: actor.userId as unknown as never,
      action: 'project.milestone_create',
      entityType: 'Project',
      entityId: projectId as unknown as never,
      metadata: { milestoneId: String(created._id), title: created.title },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return created.toObject();
  }

  async updateMilestone(
    projectId: string,
    milestoneId: string,
    input: {
      title?: string;
      description?: string;
      dueDate?: Date;
      status?: 'pending' | 'in_progress' | 'completed' | 'delayed';
      order?: number;
      clientVisible?: boolean;
    },
    actor: AuthenticatedUser,
    meta: RequestMeta
  ) {
    const project = await projectRepository.findById(projectId);
    if (!project || !(await accessService.canAccessProject(actor, project as never))) {
      throw new ApiError(404, 'Project not found');
    }
    if (!accessService.canViewAllProjects(actor)) {
      const employeeId = await accessService.resolveEmployeeId(actor);
      const relation = accessService.getProjectRelation(project as never, employeeId);
      if (!relation.isManager && !relation.isTeamLeader) {
        throw new ApiError(403, 'Only project managers or team leaders can manage milestones');
      }
    }

    const existing = await ProjectMilestone.findOne({
      _id: new Types.ObjectId(milestoneId),
      projectId: new Types.ObjectId(projectId),
    });
    if (!existing) {
      throw new ApiError(404, 'Milestone not found');
    }

    if (input.title !== undefined) existing.title = input.title.trim();
    if (input.description !== undefined) existing.description = input.description.trim();
    if (input.dueDate !== undefined) existing.dueDate = input.dueDate;
    if (input.order !== undefined) existing.order = input.order;
    if (input.clientVisible !== undefined) existing.clientVisible = input.clientVisible;
    if (input.status !== undefined) {
      existing.status = input.status;
      existing.completedAt = input.status === 'completed' ? new Date() : undefined;
    }

    await existing.save();

    await auditLogRepository.create({
      actorUserId: actor.userId as unknown as never,
      action: 'project.milestone_update',
      entityType: 'Project',
      entityId: projectId as unknown as never,
      metadata: { milestoneId, status: existing.status },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return existing.toObject();
  }

  async deleteMilestone(
    projectId: string,
    milestoneId: string,
    actor: AuthenticatedUser,
    meta: RequestMeta
  ) {
    const project = await projectRepository.findById(projectId);
    if (!project || !(await accessService.canAccessProject(actor, project as never))) {
      throw new ApiError(404, 'Project not found');
    }
    if (!accessService.canViewAllProjects(actor)) {
      const employeeId = await accessService.resolveEmployeeId(actor);
      const relation = accessService.getProjectRelation(project as never, employeeId);
      if (!relation.isManager && !relation.isTeamLeader) {
        throw new ApiError(403, 'Only project managers or team leaders can manage milestones');
      }
    }

    const deleted = await ProjectMilestone.findOneAndDelete({
      _id: new Types.ObjectId(milestoneId),
      projectId: new Types.ObjectId(projectId),
    });
    if (!deleted) {
      throw new ApiError(404, 'Milestone not found');
    }

    await auditLogRepository.create({
      actorUserId: actor.userId as unknown as never,
      action: 'project.milestone_delete',
      entityType: 'Project',
      entityId: projectId as unknown as never,
      metadata: { milestoneId, title: deleted.title },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return { deleted: true, milestoneId };
  }

  async getProjectAnalytics(projectId: string, actor: AuthenticatedUser) {
    const project = await projectRepository.findById(projectId);
    if (!project || !(await accessService.canAccessProject(actor, project as never))) {
      throw new ApiError(404, 'Project not found');
    }

    const pid = new Types.ObjectId(projectId);
    const now = new Date();
    const [statusAgg, overdueCount, milestones] = await Promise.all([
      Task.aggregate<{ _id: string; count: number }>([
        { $match: { projectId: pid } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      Task.countDocuments({
        projectId: pid,
        status: { $ne: 'completed' },
        dueDate: { $lt: now },
      }),
      ProjectMilestone.find({ projectId: pid }).select('status dueDate').lean(),
    ]);

    const taskBreakdown: Record<string, number> = {
      todo: 0,
      in_progress: 0,
      in_review: 0,
      completed: 0,
      cancelled: 0,
    };
    for (const row of statusAgg) {
      taskBreakdown[row._id] = row.count;
    }

    const milestoneSummary = {
      total: milestones.length,
      completed: milestones.filter((m) => m.status === 'completed').length,
      delayed: milestones.filter(
        (m) => m.status === 'delayed' || (m.status !== 'completed' && new Date(m.dueDate) < now)
      ).length,
    };

    return {
      projectId,
      progress: project.progress ?? 0,
      completedTaskCount: project.completedTaskCount ?? 0,
      totalTaskCount: project.totalTaskCount ?? 0,
      estimatedHours: project.estimatedHours ?? 0,
      overdueTaskCount: overdueCount,
      taskBreakdown,
      milestoneSummary,
    };
  }
}

export const projectService = new ProjectService();
