import { ClientSession, Types } from 'mongoose';
import { PERMISSIONS } from '../config/permissions.js';
import {
  AuditLog,
  Project,
  Task,
  TaskStatus,
  TaskStatusHistory,
} from '../models/index.js';
import { taskRepository } from '../repositories/task.repository.js';
import { emitToProject } from '../sockets/socket.js';
import { AuthenticatedUser } from '../types/auth.types.js';
import { ApiError } from '../utils/ApiError.js';
import { withTransaction } from '../utils/transaction.js';
import { accessService, toIdString } from './access.service.js';
import { RequestMeta } from './auth.service.js';
import { cacheService } from './cache.service.js';
import { NotificationInput, notificationService } from './notification.service.js';
import { projectProgressService } from './projectProgress.service.js';

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  todo: 'To Do',
  in_progress: 'In Progress',
  in_review: 'In Review',
  completed: 'Completed',
};

export const STATUS_REASON_MIN = 10;
export const STATUS_REASON_MAX = 500;

interface TaskLean {
  _id: Types.ObjectId;
  title: string;
  projectId: Types.ObjectId;
  assigneeId?: Types.ObjectId;
  reporterId?: Types.ObjectId;
  createdBy?: Types.ObjectId;
  assignedBy?: Types.ObjectId;
  status: TaskStatus;
}

export interface TransitionPermission {
  allowed: boolean;
  reason?: string;
}

/**
 * The only code path allowed to change a task's status. Every transition:
 *  1. validates task, user permission and requested status,
 *  2. requires a meaningful reason,
 *  3. updates the task with an optimistic-concurrency guard on the current status,
 *  4. appends a permanent task_status_history record,
 * all inside one MongoDB transaction, and notifies relevant users after commit.
 */
export class TaskStatusService {
  /**
   * Transition rules:
   *  - task.status.update is required for any move;
   *  - without task.status.manage the user must be the assignee, reporter,
   *    project manager or team leader of the task;
   *  - moving INTO Completed requires task.status.complete, unless the user is
   *    the reporter, project manager or team leader (the people who verify work).
   */
  async evaluatePermission(
    user: AuthenticatedUser,
    task: TaskLean,
    toStatus: TaskStatus
  ): Promise<TransitionPermission> {
    if (!accessService.hasPermission(user, PERMISSIONS.TASK_STATUS_UPDATE)) {
      return { allowed: false, reason: 'You do not have permission to change task status' };
    }

    const employeeId = await accessService.resolveEmployeeId(user);
    const project = await Project.findById(task.projectId, {
      managerId: 1,
      teamLeaderId: 1,
      memberIds: 1,
    }).lean();
    const relation = project
      ? accessService.getProjectRelation(project, employeeId)
      : { isManager: false, isTeamLeader: false, isMember: false, isParticipant: false };
    const isAssigner =
      Boolean(
        employeeId &&
          (toIdString(task.reporterId) === employeeId ||
            toIdString(task.assignedBy) === employeeId)
      ) || Boolean(task.createdBy && toIdString(task.createdBy) === user.userId);
    const isLead = relation.isManager || relation.isTeamLeader;
    const canManage = accessService.hasPermission(user, PERMISSIONS.TASK_STATUS_MANAGE);

    if (!canManage && !isAssigner && !isLead) {
      return {
        allowed: false,
        reason: 'Only the task assigner, project manager, team leader, or an authorized manager can change task status',
      };
    }

    if (
      toStatus === 'completed' &&
      !accessService.hasPermission(user, PERMISSIONS.TASK_STATUS_COMPLETE) &&
      !isAssigner &&
      !isLead
    ) {
      return {
        allowed: false,
        reason: 'Only the task assigner, project manager or team leader can mark this task as Completed',
      };
    }

    return { allowed: true };
  }

  async transition(
    input: {
      taskId: string;
      toStatus: TaskStatus;
      reason: string;
      expectedStatus?: TaskStatus;
    },
    user: AuthenticatedUser,
    meta: RequestMeta
  ) {
    const reason = input.reason.trim();
    if (reason.length < STATUS_REASON_MIN || reason.length > STATUS_REASON_MAX) {
      throw new ApiError(
        400,
        `A reason between ${STATUS_REASON_MIN} and ${STATUS_REASON_MAX} characters is required`
      );
    }
    if (!TASK_STATUS_LABELS[input.toStatus]) {
      throw new ApiError(400, 'Invalid task status');
    }

    const task = await Task.findById(input.taskId).lean<TaskLean>();
    if (!task || !(await accessService.canAccessTask(user, task))) {
      throw new ApiError(404, 'Task not found');
    }
    if (input.expectedStatus && input.expectedStatus !== task.status) {
      throw new ApiError(
        409,
        `This task is now "${TASK_STATUS_LABELS[task.status]}". Refresh the board and try again.`
      );
    }
    if (task.status === input.toStatus) {
      throw new ApiError(400, `Task is already in "${TASK_STATUS_LABELS[task.status]}"`);
    }

    const permission = await this.evaluatePermission(user, task, input.toStatus);
    if (!permission.allowed) {
      throw new ApiError(403, permission.reason ?? 'Transition not permitted');
    }

    const employeeId = await accessService.resolveEmployeeId(user);
    const previousStatus = task.status;
    const now = new Date();
    const recipients = await this.resolveRecipients(task, user.userId);

    const { history, notifications } = await withTransaction(async (session) => {
      // Optimistic concurrency: only succeeds if nobody changed the status meanwhile.
      const updated = await Task.findOneAndUpdate(
        { _id: task._id, status: previousStatus },
        {
          $set: {
            status: input.toStatus,
            completedAt: input.toStatus === 'completed' ? now : null,
          },
        },
        { session, returnDocument: 'after' }
      ).lean();
      if (!updated) {
        throw new ApiError(
          409,
          'The task status was changed by someone else. Refresh and try again.'
        );
      }

      const [historyDoc] = await TaskStatusHistory.create(
        [
          {
            taskId: task._id,
            projectId: task.projectId,
            changedByUserId: user.userId,
            changedByEmployeeId: employeeId,
            previousStatus,
            newStatus: input.toStatus,
            reason,
            changedAt: now,
            additionalMetadata: {
              isReopen: previousStatus === 'completed',
              source: 'status_transition',
            },
          },
        ],
        { session }
      );

      await AuditLog.create(
        [
          {
            actorUserId: user.userId,
            action: 'task.status_change',
            entityType: 'Task',
            entityId: task._id,
            metadata: { previousStatus, newStatus: input.toStatus, reason },
            ipAddress: meta.ipAddress,
            userAgent: meta.userAgent,
          },
        ],
        { session }
      );

      const notifs = await this.createStatusNotifications(
        recipients,
        task,
        previousStatus,
        input.toStatus,
        reason,
        user,
        session
      );

      return { history: historyDoc, notifications: notifs };
    });

    await notificationService.emitCreated(notifications);
    await projectProgressService.recalculate(String(task.projectId), {
      actorUserId: user.userId,
    });
    await cacheService.invalidatePattern('ws:dashboard:*');

    const populated = await taskRepository.findByIdWithRelations(input.taskId);
    if (populated) {
      emitToProject(String(task.projectId), 'task:updated', populated);
      emitToProject(String(task.projectId), 'task:status_changed', {
        taskId: input.taskId,
        previousStatus,
        newStatus: input.toStatus,
        historyId: String(history._id),
      });
    }
    return { task: populated, history: history.toObject() };
  }

  /** Initial history entry written when a task is created (previousStatus = null). */
  async recordInitialStatus(
    task: { _id: Types.ObjectId | string; projectId: Types.ObjectId | string; status: TaskStatus },
    user: AuthenticatedUser,
    employeeId?: string
  ) {
    await TaskStatusHistory.create({
      taskId: task._id,
      projectId: task.projectId,
      changedByUserId: user.userId,
      changedByEmployeeId: employeeId,
      previousStatus: null,
      newStatus: task.status,
      reason: 'Task created',
      changedAt: new Date(),
      additionalMetadata: { source: 'task_created' },
    });
  }

  async getHistory(user: AuthenticatedUser, taskId: string) {
    if (!accessService.hasPermission(user, PERMISSIONS.TASK_HISTORY_READ)) {
      throw new ApiError(403, 'You do not have permission to view task history');
    }
    const task = await Task.findById(taskId).lean<TaskLean>();
    if (!task || !(await accessService.canAccessTask(user, task))) {
      throw new ApiError(404, 'Task not found');
    }
    return TaskStatusHistory.find({ taskId })
      .sort({ changedAt: -1, _id: -1 })
      .populate({ path: 'changedByUserId', select: 'firstName lastName email' })
      .populate({ path: 'changedByEmployeeId', select: 'firstName lastName employeeCode profilePhotoUrl' })
      .lean();
  }

  /** Allowed target statuses for the user, used by the UI to enable drop targets. */
  async getAllowedTransitions(user: AuthenticatedUser, taskId: string) {
    const task = await Task.findById(taskId).lean<TaskLean>();
    if (!task || !(await accessService.canAccessTask(user, task))) {
      throw new ApiError(404, 'Task not found');
    }
    const result: Record<string, TransitionPermission> = {};
    for (const status of Object.keys(TASK_STATUS_LABELS) as TaskStatus[]) {
      if (status === task.status) continue;
      result[status] = await this.evaluatePermission(user, task, status);
    }
    return { currentStatus: task.status, transitions: result };
  }

  private async resolveRecipients(task: TaskLean, actorUserId: string): Promise<string[]> {
    const employeeIds = await accessService.getTaskParticipantEmployeeIds(task);
    const map = await accessService.employeeIdsToUserIds(employeeIds);
    return Array.from(new Set(map.values())).filter((uid) => uid !== actorUserId);
  }

  private async createStatusNotifications(
    recipients: string[],
    task: TaskLean,
    from: TaskStatus,
    to: TaskStatus,
    reason: string,
    actor: AuthenticatedUser,
    session: ClientSession
  ) {
    const inputs: NotificationInput[] = recipients.map((recipientUserId) => ({
      recipientUserId,
      title: from === 'completed' ? 'Task Reopened' : 'Task Status Changed',
      message: `${actor.firstName} ${actor.lastName} moved "${task.title}" from ${TASK_STATUS_LABELS[from]} to ${TASK_STATUS_LABELS[to]}. Reason: ${reason}`,
      type: 'task_status_changed',
      entityType: 'Task',
      entityId: String(task._id),
      actionUrl: `/tasks/${String(task._id)}`,
      actionLabel: 'View Task',
      metadata: { previousStatus: from, newStatus: to, reason },
    }));
    return notificationService.createInSession(inputs, session);
  }
}

export const taskStatusService = new TaskStatusService();
