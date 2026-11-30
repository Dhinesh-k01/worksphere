import { ITask, Task, TaskStatusHistory } from '../models/index.js';
import { PaginatedResult, PaginationOptions } from '../types/pagination.types.js';
import { BaseRepository } from './base.repository.js';

export class TaskRepository extends BaseRepository<ITask> {
  constructor() {
    super(Task);
  }

  async findPaginatedWithRelations(
    filter: Record<string, unknown>,
    pagination: PaginationOptions
  ): Promise<PaginatedResult<Record<string, unknown>>> {
    const page = await this.findPaginated(filter, pagination, {
      populate: [
        { path: 'projectId', select: 'name code status managerId teamLeaderId' },
        { path: 'assigneeId', select: 'firstName lastName employeeCode profilePhotoUrl designation' },
        { path: 'reporterId', select: 'firstName lastName employeeCode' },
        { path: 'assignedBy', select: 'firstName lastName employeeCode designation' },
        { path: 'taskManagerId', select: 'firstName lastName employeeCode designation' },
        { path: 'collaboratorIds', select: 'firstName lastName employeeCode profilePhotoUrl designation' },
      ],
    });

    if (page.items.length > 0) {
      const taskIds = page.items.map((item) => String(item._id));
      const latestHistories = await TaskStatusHistory.find(
        { taskId: { $in: taskIds } },
        { taskId: 1, reason: 1, changedAt: 1 }
      )
        .sort({ changedAt: -1 })
        .lean();

      const reasonByTask = new Map<string, string>();
      for (const h of latestHistories) {
        const key = String(h.taskId);
        if (!reasonByTask.has(key) && h.reason) {
          reasonByTask.set(key, h.reason);
        }
      }
      page.items = page.items.map((item) => ({
        ...item,
        lastStatusReason: reasonByTask.get(String(item._id)) ?? null,
      }));
    }

    return page;
  }

  async findByIdWithRelations(id: string) {
    return this.findById(id, {
      populate: [
        { path: 'projectId', select: 'name code status managerId teamLeaderId' },
        { path: 'assigneeId', select: 'firstName lastName employeeCode email profilePhotoUrl designation' },
        { path: 'reporterId', select: 'firstName lastName employeeCode email designation' },
        { path: 'assignedBy', select: 'firstName lastName employeeCode email designation' },
        { path: 'taskManagerId', select: 'firstName lastName employeeCode email designation' },
        { path: 'collaboratorIds', select: 'firstName lastName employeeCode email profilePhotoUrl designation' },
      ],
    });
  }
}

export const taskRepository = new TaskRepository();
