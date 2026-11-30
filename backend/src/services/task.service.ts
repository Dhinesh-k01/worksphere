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
import { RequestMeta } from './auth.service.js';
import { cacheService } from './cache.service.js';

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

  async listTasks(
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
      query.$or = [
        { title: { $regex: pagination.search, $options: 'i' } },
        { description: { $regex: pagination.search, $options: 'i' } },
      ];
    }
    return taskRepository.findPaginatedWithRelations(query, pagination);
  }

  async getTaskById(id: string) {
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

  async createTask(
    input: {
      title: string;
      description?: string;
      projectId: string;
      assigneeId?: string | null;
      reporterId?: string;
      priority: 'low' | 'medium' | 'high' | 'urgent';
      status: 'todo' | 'in_progress' | 'in_review' | 'completed';
      dueDate?: Date | null;
      estimatedHours?: number;
      tags: string[];
    },
    actor: AuthenticatedUser,
    meta: RequestMeta
  ) {
    await this.validateTaskReferences(input.projectId, input.assigneeId);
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
      const assigneeEmp = await employeeRepository.findById(input.assigneeId);
      if (assigneeEmp?.userId) {
        await notificationService.notifyUser({
          recipientUserId: String(assigneeEmp.userId),
          title: 'New Task Assigned',
          message: `You have been assigned to "${input.title}".`,
          type: 'task_assigned',
          entityType: 'Task',
          entityId: String(created._id),
        });
      }
    }

    await cacheService.invalidatePattern('ws:dashboard:*');
    return taskRepository.findByIdWithRelations(String(created._id));
  }

  async updateTask(
    id: string,
    input: Record<string, unknown>,
    actorUserId: string,
    meta: RequestMeta
  ) {
    const existing = await taskRepository.findById(id);
    if (!existing) {
      throw new ApiError(404, 'Task not found');
    }

    await this.validateTaskReferences(
      undefined,
      input.assigneeId as string | null | undefined
    );

    const updatePayload: Record<string, unknown> = { ...input };
    if (input.status === 'completed' && existing.status !== 'completed') {
      updatePayload.completedAt = new Date();
    } else if (input.status && input.status !== 'completed') {
      updatePayload.completedAt = null;
    }

    await taskRepository.updateById(id, { $set: updatePayload });

    await auditLogRepository.create({
      actorUserId: actorUserId as unknown as never,
      action: 'task.update',
      entityType: 'Task',
      entityId: id as unknown as never,
      metadata: updatePayload,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    await cacheService.invalidatePattern('ws:dashboard:*');
    const populated = await taskRepository.findByIdWithRelations(id);
    if (populated) {
      const projId =
        typeof existing.projectId === 'object'
          ? String(existing.projectId)
          : String(existing.projectId);
      emitToProject(projId, 'task:updated', populated);
    }
    return populated;
  }

  async addComment(
    taskId: string,
    content: string,
    actor: AuthenticatedUser,
    meta: RequestMeta
  ) {
    const task = await taskRepository.findById(taskId);
    if (!task) {
      throw new ApiError(404, 'Task not found');
    }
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
    const task = await taskRepository.findById(taskId);
    if (!task) {
      throw new ApiError(404, 'Task not found');
    }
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
