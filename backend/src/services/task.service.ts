import { Types } from 'mongoose';
import { Conversation, Project, TaskAssignmentHistory, TaskStatus } from '../models/index.js';
import { auditLogRepository } from '../repositories/auditLog.repository.js';
import { employeeRepository } from '../repositories/employee.repository.js';
import { projectRepository } from '../repositories/project.repository.js';
import { taskRepository } from '../repositories/task.repository.js';
import { taskAttachmentRepository } from '../repositories/taskAttachment.repository.js';
import { taskCommentRepository } from '../repositories/taskComment.repository.js';
import { emitToConversation, emitToProject } from '../sockets/socket.js';
import { notificationService } from './notification.service.js';
import { AuthenticatedUser } from '../types/auth.types.js';
import { PaginationOptions } from '../types/pagination.types.js';
import { ApiError } from '../utils/ApiError.js';
import { escapeRegex } from '../utils/regex.js';
import { accessService, toIdString } from './access.service.js';
import { RequestMeta } from './auth.service.js';
import { cacheService } from './cache.service.js';
import { projectProgressService } from './projectProgress.service.js';
import { taskStatusService } from './taskStatus.service.js';

const formatDueDate = (date?: Date | null) =>
  date
    ? new Date(date).toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
      })
    : 'No deadline';

export class TaskService {
  private async validateTaskReferences(
    projectId?: string,
    assigneeId?: string | null
  ) {
    if (projectId) {
      const project = await projectRepository.findById(projectId);
      if (!project) {
        throw new ApiError(400, 'Referenced project does not exist');
      }
    }
    if (assigneeId) {
      const assignee = await employeeRepository.findById(assigneeId);
      if (!assignee) {
        throw new ApiError(400, 'Referenced assignee employee does not exist');
      }
    }
  }

  private async resolveActorEmployeeId(
    user: AuthenticatedUser,
    fallbackEmployeeId?: string
  ): Promise<string> {
    if (fallbackEmployeeId) return fallbackEmployeeId;
    if (user.employeeId) return user.employeeId;
    const emp = await employeeRepository.findOne({ email: user.email });
    if (emp) return String(emp._id);
    const anyEmp = await employeeRepository.findOne({});
    if (anyEmp) return String(anyEmp._id);
    throw new ApiError(
      400,
      'A reporter employee profile is required. Create an employee record first.'
    );
  }

  private async getAccessibleTaskOrThrow(user: AuthenticatedUser, id: string) {
    const task = await taskRepository.findById(id);
    if (!task || !(await accessService.canAccessTask(user, task as never))) {
      throw new ApiError(404, 'Task not found');
    }
    return task;
  }

  async listTasks(
    user: AuthenticatedUser,
    pagination: PaginationOptions,
    filters: {
      projectId?: string;
      assigneeId?: string;
      status?: string;
      priority?: string;
      overdue?: boolean;
      dueDateFrom?: string;
      dueDateTo?: string;
    }
  ) {
    const query: Record<string, unknown> = {};
    const and: Record<string, unknown>[] = [];
    if (filters.projectId) query.projectId = filters.projectId;
    if (filters.assigneeId) query.assigneeId = filters.assigneeId;
    if (filters.status) query.status = filters.status;
    if (filters.priority) query.priority = filters.priority;
    if (filters.overdue) {
      query.dueDate = { $lt: new Date() };
      query.status = { $ne: 'completed' };
    } else if (filters.dueDateFrom || filters.dueDateTo) {
      const dueRange: Record<string, Date> = {};
      if (filters.dueDateFrom) dueRange.$gte = new Date(filters.dueDateFrom);
      if (filters.dueDateTo) dueRange.$lte = new Date(filters.dueDateTo);
      query.dueDate = dueRange;
    }
    if (pagination.search) {
      const pattern = escapeRegex(pagination.search);
      and.push({
        $or: [
          { title: { $regex: pattern, $options: 'i' } },
          { description: { $regex: pattern, $options: 'i' } },
        ],
      });
    }
    // Employees only see tasks of projects they participate in, or tasks they own.
    const scope = await accessService.buildTaskScopeFilter(user);
    if (scope) and.push(scope);
    if (and.length > 0) query.$and = and;
    return taskRepository.findPaginatedWithRelations(query, pagination);
  }

  async getTaskById(user: AuthenticatedUser, id: string) {
    const rawTask = await this.getAccessibleTaskOrThrow(user, id);
    const task = await taskRepository.findByIdWithRelations(id);
    if (!task) {
      throw new ApiError(404, 'Task not found');
    }
    const [comments, attachments, editPermission, assignmentHistory] = await Promise.all([
      taskCommentRepository.findByTaskId(id),
      taskAttachmentRepository.findByTaskId(id),
      accessService.canEditTaskDetails(user, rawTask as never),
      this.getAssignmentHistory(user, id),
    ]);
    return {
      ...task,
      comments,
      attachments,
      canEdit: editPermission.allowed,
      assignmentHistory,
    };
  }

  async getAssignmentHistory(user: AuthenticatedUser, taskId: string) {
    await this.getAccessibleTaskOrThrow(user, taskId);
    return TaskAssignmentHistory.find({ taskId })
      .sort({ changedAt: -1 })
      .populate([
        { path: 'previousAssigneeId', select: 'firstName lastName employeeCode designation' },
        { path: 'newAssigneeId', select: 'firstName lastName employeeCode designation' },
        { path: 'affectedEmployeeId', select: 'firstName lastName employeeCode designation' },
        { path: 'changedByUserId', select: 'firstName lastName email' },
        { path: 'changedByEmployeeId', select: 'firstName lastName employeeCode designation' },
      ])
      .lean();
  }

  private async notifyAssignment(
    task: { _id: unknown; title: string; priority: string; dueDate?: Date | null },
    projectId: string,
    assigneeEmployeeId: string,
    actor: AuthenticatedUser
  ) {
    const [userMap, project] = await Promise.all([
      accessService.employeeIdsToUserIds([assigneeEmployeeId]),
      Project.findById(projectId, { name: 1, code: 1 }).lean(),
    ]);
    const recipientUserId = userMap.get(assigneeEmployeeId);
    if (!recipientUserId || recipientUserId === actor.userId) return;

    const taskId = String(task._id);
    await notificationService.notifyUser({
      recipientUserId,
      title: 'New Task Assigned',
      message: `You have been assigned a new task: ${task.title}.`,
      type: 'task_assigned',
      entityType: 'Task',
      entityId: taskId,
      actionUrl: `/tasks/${taskId}`,
      actionLabel: 'View Task',
      metadata: {
        taskTitle: task.title,
        projectId,
        projectName: project?.name ?? '',
        projectCode: project?.code ?? '',
        assignedByUserId: actor.userId,
        assignedByName: `${actor.firstName} ${actor.lastName}`.trim(),
        priority: task.priority,
        dueDate: task.dueDate ?? null,
        dueDateLabel: formatDueDate(task.dueDate),
        playSound: true,
      },
    });
  }

  async createTask(
    input: {
      title: string;
      description?: string;
      projectId: string;
      assigneeId?: string | null;
      reporterId?: string;
      taskManagerId?: string | null;
      collaboratorIds?: string[];
      priority: 'low' | 'medium' | 'high' | 'urgent';
      status: TaskStatus;
      dueDate?: Date | null;
      estimatedHours?: number;
      tags: string[];
    },
    actor: AuthenticatedUser,
    meta: RequestMeta
  ) {
    await this.validateTaskReferences(input.projectId, input.assigneeId);
    const project = await Project.findById(input.projectId, {
      managerId: 1,
      teamLeaderId: 1,
      memberIds: 1,
    }).lean();
    if (!(await accessService.canAccessProject(actor, project))) {
      throw new ApiError(403, 'You can only create tasks in projects you belong to');
    }
    const reporterId = await this.resolveActorEmployeeId(actor, input.reporterId);
    const actorEmployeeId = await accessService.resolveEmployeeId(actor);
    const uniqueCollaborators = Array.from(new Set(input.collaboratorIds ?? []));

    const created = await taskRepository.create({
      title: input.title,
      description: input.description ?? '',
      projectId: input.projectId as unknown as never,
      assigneeId: input.assigneeId ? (input.assigneeId as unknown as never) : undefined,
      reporterId: reporterId as unknown as never,
      createdBy: actor.userId as unknown as never,
      assignedBy: input.assigneeId
        ? ((actorEmployeeId ?? reporterId) as unknown as never)
        : undefined,
      taskManagerId: input.taskManagerId ? (input.taskManagerId as unknown as never) : undefined,
      collaboratorIds: uniqueCollaborators as unknown as never[],
      priority: input.priority,
      status: input.status,
      dueDate: input.dueDate ?? undefined,
      completedAt: input.status === 'completed' ? new Date() : undefined,
      estimatedHours: input.estimatedHours,
      tags: input.tags,
    });

    await taskStatusService.recordInitialStatus(
      { _id: created._id as never, projectId: created.projectId, status: input.status },
      actor,
      actorEmployeeId
    );

    if (input.assigneeId) {
      await TaskAssignmentHistory.create({
        taskId: created._id,
        projectId: created.projectId,
        action: 'assigned',
        previousAssigneeId: null,
        newAssigneeId: new Types.ObjectId(input.assigneeId),
        changedByUserId: new Types.ObjectId(actor.userId),
        changedByEmployeeId: actorEmployeeId ? new Types.ObjectId(actorEmployeeId) : undefined,
        changedAt: new Date(),
      });
    }

    await auditLogRepository.create({
      actorUserId: actor.userId as unknown as never,
      action: 'task.create',
      entityType: 'Task',
      entityId: created._id as never,
      metadata: { title: input.title, projectId: input.projectId },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    if (input.assigneeId) {
      await this.notifyAssignment(
        {
          _id: created._id,
          title: input.title,
          priority: input.priority,
          dueDate: input.dueDate,
        },
        input.projectId,
        input.assigneeId,
        actor
      );
    }

    await projectProgressService.recalculate(input.projectId, {
      actorUserId: actor.userId,
    });
    await cacheService.invalidatePattern('ws:dashboard:*');
    const populated = await taskRepository.findByIdWithRelations(String(created._id));
    if (populated) emitToProject(input.projectId, 'task:created', populated);
    return populated;
  }

  async updateTask(
    id: string,
    input: Record<string, unknown>,
    actor: AuthenticatedUser,
    meta: RequestMeta
  ) {
    if (input.status !== undefined) {
      // Status changes must go through the transition service so a reason and
      // a permanent history record are always captured.
      throw new ApiError(
        400,
        'Task status cannot be changed here. Use PATCH /tasks/:id/status with a reason.'
      );
    }

    const existing = await this.getAccessibleTaskOrThrow(actor, id);
    const editPermission = await accessService.canEditTaskDetails(actor, existing as never);

    const RESTRICTED_FIELDS = [
      'title',
      'description',
      'priority',
      'dueDate',
      'assigneeId',
      'assignedBy',
      'taskManagerId',
      'collaboratorIds',
      'estimatedHours',
      'tags',
    ];
    const touchesRestricted = RESTRICTED_FIELDS.some((field) => input[field] !== undefined);
    if (touchesRestricted && !editPermission.allowed) {
      throw new ApiError(
        403,
        editPermission.reason ??
          'You do not have permission to edit this task. Please contact the task assigner or project manager.'
      );
    }

    if (!editPermission.allowed && input.actualHours !== undefined) {
      const empId = await accessService.resolveEmployeeId(actor);
      const collaborators = (existing.collaboratorIds as unknown[] | undefined) ?? [];
      const isWorker =
        Boolean(empId) &&
        (toIdString(existing.assigneeId as never) === empId ||
          collaborators.some((c) => toIdString(c as never) === empId));
      if (!isWorker) {
        throw new ApiError(
          403,
          'You do not have permission to edit this task. Please contact the task assigner or project manager.'
        );
      }
    }

    await this.validateTaskReferences(
      undefined,
      input.assigneeId as string | null | undefined
    );

    const { reassignmentReason, ...restInput } = input;
    const updatePayload: Record<string, unknown> = { ...restInput };
    if (Array.isArray(input.collaboratorIds)) {
      updatePayload.collaboratorIds = Array.from(new Set(input.collaboratorIds));
    }

    const actorEmployeeId = await accessService.resolveEmployeeId(actor);
    const previousAssignee = existing.assigneeId ? String(existing.assigneeId) : undefined;
    const hasAssigneeChange =
      input.assigneeId !== undefined &&
      (input.assigneeId ? String(input.assigneeId) : undefined) !== previousAssignee;

    if (hasAssigneeChange && input.assigneeId && !input.assignedBy && actorEmployeeId) {
      updatePayload.assignedBy = actorEmployeeId;
    }

    const unsetFields: Record<string, 1> = {};
    if (input.assigneeId === null) {
      delete updatePayload.assigneeId;
      unsetFields.assigneeId = 1;
    }
    if (input.taskManagerId === null) {
      delete updatePayload.taskManagerId;
      unsetFields.taskManagerId = 1;
    }

    await taskRepository.updateById(id, {
      ...(Object.keys(updatePayload).length > 0 ? { $set: updatePayload } : {}),
      ...(Object.keys(unsetFields).length > 0 ? { $unset: unsetFields } : {}),
    });

    await auditLogRepository.create({
      actorUserId: actor.userId as unknown as never,
      action: hasAssigneeChange ? 'task.reassign' : 'task.update',
      entityType: 'Task',
      entityId: id as unknown as never,
      metadata: {
        previous: {
          title: existing.title,
          priority: existing.priority,
          dueDate: existing.dueDate,
          assigneeId: previousAssignee ?? null,
        },
        updated: updatePayload,
        reassignmentReason,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    const newAssignee = input.assigneeId ? String(input.assigneeId) : undefined;
    if (hasAssigneeChange) {
      await TaskAssignmentHistory.create({
        taskId: new Types.ObjectId(id),
        projectId: new Types.ObjectId(String(existing.projectId)),
        action: newAssignee ? (previousAssignee ? 'reassigned' : 'assigned') : 'unassigned',
        previousAssigneeId: previousAssignee ? new Types.ObjectId(previousAssignee) : null,
        newAssigneeId: newAssignee ? new Types.ObjectId(newAssignee) : null,
        changedByUserId: new Types.ObjectId(actor.userId),
        changedByEmployeeId: actorEmployeeId ? new Types.ObjectId(actorEmployeeId) : undefined,
        reason: typeof reassignmentReason === 'string' ? reassignmentReason : undefined,
        changedAt: new Date(),
      });

      if (newAssignee) {
        await this.notifyAssignment(
          {
            _id: existing._id,
            title: (input.title as string | undefined) ?? (existing.title as string),
            priority: (input.priority as string | undefined) ?? (existing.priority as string),
            dueDate:
              input.dueDate !== undefined
                ? (input.dueDate as Date | null)
                : (existing.dueDate as Date | undefined),
          },
          String(existing.projectId),
          newAssignee,
          actor
        );
      }

      const conv = await Conversation.findOne(
        { conversationType: 'task', taskId: new Types.ObjectId(id) },
        { _id: 1 }
      ).lean();
      const assignmentPayload = {
        taskId: id,
        projectId: String(existing.projectId),
        previousAssigneeId: previousAssignee ?? null,
        newAssigneeId: newAssignee ?? null,
        changedByUserId: actor.userId,
      };
      emitToProject(String(existing.projectId), 'task:assignment:changed', assignmentPayload);
      if (conv) {
        emitToConversation(String(conv._id), 'task:assignment:changed', assignmentPayload);
      }
    }

    await cacheService.invalidatePattern('ws:dashboard:*');
    const populated = await taskRepository.findByIdWithRelations(id);
    if (populated) {
      emitToProject(String(existing.projectId), 'task:updated', populated);
      const conv = await Conversation.findOne(
        { conversationType: 'task', taskId: new Types.ObjectId(id) },
        { _id: 1 }
      ).lean();
      if (conv) {
        emitToConversation(String(conv._id), 'task:updated', populated);
      }
    }
    return populated;
  }

  async addCollaborator(
    taskId: string,
    employeeId: string,
    actor: AuthenticatedUser,
    meta: RequestMeta,
    reason?: string
  ) {
    const existing = await this.getAccessibleTaskOrThrow(actor, taskId);
    const editPermission = await accessService.canEditTaskDetails(actor, existing as never);
    if (!editPermission.allowed) {
      throw new ApiError(
        403,
        editPermission.reason ??
          'You do not have permission to manage task collaborators. Please contact the task assigner or project manager.'
      );
    }

    const emp = await employeeRepository.findById(employeeId);
    if (!emp) throw new ApiError(400, 'Referenced collaborator employee does not exist');

    const collaborators = (existing.collaboratorIds as unknown[] | undefined) ?? [];
    const already = collaborators.some((c) => toIdString(c as never) === employeeId);
    if (already) {
      throw new ApiError(409, 'Employee is already a collaborator on this task');
    }

    await taskRepository.updateById(taskId, {
      $addToSet: { collaboratorIds: new Types.ObjectId(employeeId) },
    });

    const actorEmployeeId = await accessService.resolveEmployeeId(actor);
    await TaskAssignmentHistory.create({
      taskId: new Types.ObjectId(taskId),
      projectId: new Types.ObjectId(String(existing.projectId)),
      action: 'collaborator_added',
      affectedEmployeeId: new Types.ObjectId(employeeId),
      changedByUserId: new Types.ObjectId(actor.userId),
      changedByEmployeeId: actorEmployeeId ? new Types.ObjectId(actorEmployeeId) : undefined,
      reason,
      changedAt: new Date(),
    });

    await auditLogRepository.create({
      actorUserId: actor.userId as unknown as never,
      action: 'task.collaborator_add',
      entityType: 'Task',
      entityId: taskId as unknown as never,
      metadata: { employeeId, reason },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    const userMap = await accessService.employeeIdsToUserIds([employeeId]);
    const recipientUserId = userMap.get(employeeId);
    if (recipientUserId && recipientUserId !== actor.userId) {
      await notificationService.notifyUser({
        recipientUserId,
        title: 'Added as Task Collaborator',
        message: `You were added as a collaborator on task: ${existing.title}.`,
        type: 'task_assigned',
        entityType: 'Task',
        entityId: taskId,
        actionUrl: `/tasks/${taskId}`,
        actionLabel: 'View Task',
      });
    }

    const populated = await taskRepository.findByIdWithRelations(taskId);
    const conv = await Conversation.findOne(
      { conversationType: 'task', taskId: new Types.ObjectId(taskId) },
      { _id: 1 }
    ).lean();
    const payload = { taskId, employeeId, task: populated };
    emitToProject(String(existing.projectId), 'task:member:added', payload);
    if (conv) emitToConversation(String(conv._id), 'task:member:added', payload);
    return populated;
  }

  async removeCollaborator(
    taskId: string,
    employeeId: string,
    actor: AuthenticatedUser,
    meta: RequestMeta,
    reason?: string
  ) {
    const existing = await this.getAccessibleTaskOrThrow(actor, taskId);
    const editPermission = await accessService.canEditTaskDetails(actor, existing as never);
    if (!editPermission.allowed) {
      throw new ApiError(
        403,
        editPermission.reason ??
          'You do not have permission to manage task collaborators. Please contact the task assigner or project manager.'
      );
    }

    await taskRepository.updateById(taskId, {
      $pull: { collaboratorIds: new Types.ObjectId(employeeId) },
    });

    const actorEmployeeId = await accessService.resolveEmployeeId(actor);
    await TaskAssignmentHistory.create({
      taskId: new Types.ObjectId(taskId),
      projectId: new Types.ObjectId(String(existing.projectId)),
      action: 'collaborator_removed',
      affectedEmployeeId: new Types.ObjectId(employeeId),
      changedByUserId: new Types.ObjectId(actor.userId),
      changedByEmployeeId: actorEmployeeId ? new Types.ObjectId(actorEmployeeId) : undefined,
      reason,
      changedAt: new Date(),
    });

    await auditLogRepository.create({
      actorUserId: actor.userId as unknown as never,
      action: 'task.collaborator_remove',
      entityType: 'Task',
      entityId: taskId as unknown as never,
      metadata: { employeeId, reason },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    const populated = await taskRepository.findByIdWithRelations(taskId);
    const conv = await Conversation.findOne(
      { conversationType: 'task', taskId: new Types.ObjectId(taskId) },
      { _id: 1 }
    ).lean();
    const payload = { taskId, employeeId, task: populated };
    emitToProject(String(existing.projectId), 'task:member:removed', payload);
    if (conv) emitToConversation(String(conv._id), 'task:member:removed', payload);
    return populated;
  }

  async addComment(
    taskId: string,
    content: string,
    actor: AuthenticatedUser,
    meta: RequestMeta
  ) {
    await this.getAccessibleTaskOrThrow(actor, taskId);
    const authorId = await this.resolveActorEmployeeId(actor);

    const created = await taskCommentRepository.create({
      taskId: taskId as unknown as never,
      authorId: authorId as unknown as never,
      content,
    });

    await auditLogRepository.create({
      actorUserId: actor.userId as unknown as never,
      action: 'task.comment_add',
      entityType: 'Task',
      entityId: taskId as unknown as never,
      metadata: { commentId: created._id },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return taskCommentRepository.findById(String(created._id), {
      populate: { path: 'authorId', select: 'firstName lastName employeeCode' },
    });
  }

  async addAttachment(
    taskId: string,
    attachment: {
      fileName: string;
      fileUrl: string;
      mimeType: string;
      sizeBytes?: number;
    },
    actor: AuthenticatedUser,
    meta: RequestMeta
  ) {
    await this.getAccessibleTaskOrThrow(actor, taskId);
    const uploadedBy = await this.resolveActorEmployeeId(actor);

    const created = await taskAttachmentRepository.create({
      taskId: taskId as unknown as never,
      uploadedBy: uploadedBy as unknown as never,
      ...attachment,
    });

    await auditLogRepository.create({
      actorUserId: actor.userId as unknown as never,
      action: 'task.attachment_add',
      entityType: 'Task',
      entityId: taskId as unknown as never,
      metadata: { fileName: attachment.fileName },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return created;
  }
}

export const taskService = new TaskService();
