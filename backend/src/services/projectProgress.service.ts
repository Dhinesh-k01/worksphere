import { Types } from 'mongoose';
import { AuditLog, Project, Task } from '../models/index.js';
import { emitToProject, emitToUsers } from '../sockets/socket.js';
import { accessService } from './access.service.js';
import { cacheService } from './cache.service.js';
import { notificationService } from './notification.service.js';

export interface ProjectProgressSnapshot {
  projectId: string;
  progress: number;
  completedTaskCount: number;
  totalTaskCount: number;
  remainingTaskCount: number;
}

export const computeProjectProgress = (
  counts: Array<{ _id: string; count: number }>,
  excludeCancelled = true
): { progress: number; completedTaskCount: number; totalTaskCount: number; remainingTaskCount: number } => {
  let completedTaskCount = 0;
  let totalTaskCount = 0;
  for (const row of counts) {
    if (excludeCancelled && row._id === 'cancelled') continue;
    totalTaskCount += row.count;
    // Only explicitly completed tasks count toward progress (in_review / overdue non-completed do not).
    if (row._id === 'completed') {
      completedTaskCount += row.count;
    }
  }
  const progress = totalTaskCount > 0 ? Math.round((completedTaskCount / totalTaskCount) * 100) : 0;
  const remainingTaskCount = Math.max(0, totalTaskCount - completedTaskCount);
  return { progress, completedTaskCount, totalTaskCount, remainingTaskCount };
};

/**
 * Centralized project progress calculation from task completion.
 * Formula: (Completed Eligible Tasks / Total Eligible Tasks) * 100.
 */
export class ProjectProgressService {
  async recalculate(
    projectId: string,
    options: { actorUserId?: string } = {}
  ): Promise<ProjectProgressSnapshot | null> {
    if (!Types.ObjectId.isValid(projectId)) return null;
    const pid = new Types.ObjectId(projectId);

    const existing = await Project.findById(pid, {
      name: 1,
      code: 1,
      status: 1,
      progress: 1,
      managerId: 1,
      teamLeaderId: 1,
      memberIds: 1,
      excludeCancelledInProgress: 1,
      autoCompleteOn100: 1,
    }).lean();
    if (!existing) return null;

    const counts = await Task.aggregate<{ _id: string; count: number }>([
      { $match: { projectId: pid } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]);

    const excludeCancelled = existing.excludeCancelledInProgress !== false;
    const { progress, completedTaskCount, totalTaskCount, remainingTaskCount } =
      computeProjectProgress(counts, excludeCancelled);

    const updateFields: Record<string, unknown> = {
      progress,
      completedTaskCount,
      totalTaskCount,
    };

    // Only auto-close if the project policy explicitly enables autoCompleteOn100.
    if (
      progress === 100 &&
      totalTaskCount > 0 &&
      existing.autoCompleteOn100 &&
      existing.status !== 'completed' &&
      existing.status !== 'cancelled'
    ) {
      updateFields.status = 'completed';
      updateFields.actualCompletionDate = new Date();
    }

    await Project.updateOne({ _id: pid }, { $set: updateFields });

    const previousProgress = existing.progress ?? 0;
    if (previousProgress !== progress && options.actorUserId) {
      await AuditLog.create({
        actorUserId: new Types.ObjectId(options.actorUserId),
        action: 'project.progress_recalculated',
        entityType: 'Project',
        entityId: pid,
        metadata: {
          previousProgress,
          newProgress: progress,
          completedTaskCount,
          totalTaskCount,
        },
      });
    }

    if (progress === 100 && previousProgress < 100 && totalTaskCount > 0) {
      const leadIds = [
        existing.managerId ? String(existing.managerId) : '',
        existing.teamLeaderId ? String(existing.teamLeaderId) : '',
      ].filter(Boolean);
      const userMap = await accessService.employeeIdsToUserIds(leadIds);
      const recipientUserIds = Array.from(new Set(userMap.values()));
      await Promise.all(
        recipientUserIds.map((recipientUserId) =>
          notificationService.notifyUser({
            recipientUserId,
            title: 'Project Tasks 100% Completed',
            message: `All ${totalTaskCount} tasks in ${existing.name} (${existing.code}) are now completed. Ready for review and closure.`,
            type: 'system',
            entityType: 'Project',
            entityId: projectId,
            actionUrl: '/projects',
            actionLabel: 'Review Project',
          })
        )
      );
    }

    const snapshot: ProjectProgressSnapshot = {
      projectId,
      progress,
      completedTaskCount,
      totalTaskCount,
      remainingTaskCount,
    };

    const participantEmpIds = accessService.getProjectParticipantEmployeeIds(existing as never);
    const participantMap = await accessService.employeeIdsToUserIds(participantEmpIds);
    const participantUserIds = Array.from(new Set(participantMap.values()));

    emitToProject(projectId, 'project:progress:updated', snapshot);
    emitToUsers(participantUserIds, 'project:progress:updated', snapshot);
    await cacheService.invalidatePattern('ws:dashboard:*');

    return snapshot;
  }
}

export const projectProgressService = new ProjectProgressService();
