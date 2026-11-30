import { ITask, Task } from '../models/index.js';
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
    return this.findPaginated(filter, pagination, {
      populate: [
        { path: 'projectId', select: 'name code status managerId teamLeaderId' },
        { path: 'assigneeId', select: 'firstName lastName employeeCode profilePhotoUrl designation' },
        { path: 'reporterId', select: 'firstName lastName employeeCode' },
        { path: 'assignedBy', select: 'firstName lastName employeeCode designation' },
        { path: 'taskManagerId', select: 'firstName lastName employeeCode designation' },
        { path: 'collaboratorIds', select: 'firstName lastName employeeCode profilePhotoUrl designation' },
      ],
    });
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
