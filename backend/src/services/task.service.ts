import { Project, TaskStatus } from '../models/index.js';
import { auditLogRepository } from '../repositories/auditLog.repository.js';
import { employeeRepository } from '../repositories/employee.repository.js';
import { projectRepository } from '../repositories/project.repository.js';
import { taskRepository } from '../repositories/task.repository.js';
import { taskAttachmentRepository } from '../repositories/taskAttachment.repository.js';
import { taskCommentRepository } from '../repositories/taskComment.repository.js';
import { emitToProject } from '../sockets/socket.js';
import { notificationService } from './notification.service.js';
import { AuthenticatedUser } from '../types/auth.types.js';
import { PaginationOptions } from '../types/pagination.types.js';
import { ApiError } from '../utils/ApiError.js';
import { escapeRegex } from '../utils/regex.js';
import { accessService } from './access.service.js';
import { RequestMeta } from './auth.service.js';
import { cacheService } from './cache.service.js';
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
    await this.getAccessibleTaskOrThrow(user, id);
    const task = await taskRepository.findByIdWithRelations(id);
    if (!task) {
      throw new ApiError(404, 'Task not found');
    }
    const [comments, attachments] = await Promise.all([
      taskCommentRepository.findByTaskId(id),
      taskAttachmentRepository.findByTaskId(id),
    ]);
    return { ...task, comments, attachments };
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

    const created = await taskRepository.create({
      title: input.title,
      description: input.description ?? '',
      projectId: input.projectId as unknown as never,
      assigneeId: input.assigneeId ? (input.assigneeId as unknown as never) : undefined,
      reporterId: reporterId as unknown as never,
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
      await accessService.resolveEmployeeId(actor)
    );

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

    await this.validateTaskReferences(
      undefined,
      input.assigneeId as string | null | undefined
    );

    const updatePayload: Record<string, unknown> = { ...input };
    await taskRepository.updateById(id, { $set: updatePayload });

    await auditLogRepository.create({
      actorUserId: actor.userId as unknown as never,
      action: 'task.update',
      entityType: 'Task',
      entityId: id as unknown as never,
      metadata: updatePayload,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    const newAssignee = input.assigneeId as string | null | undefined;
    const previousAssignee = existing.assigneeId ? String(existing.assigneeId) : undefined;
    if (newAssignee && newAssignee !== previousAssignee) {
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

    await cacheService.invalidatePattern('ws:dashboard:*');
    const populated = await taskRepository.findByIdWithRelations(id);
    if (populated) {
      emitToProject(String(existing.projectId), 'task:updated', populated);
    }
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
