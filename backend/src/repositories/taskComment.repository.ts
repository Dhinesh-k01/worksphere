import { ITaskComment, TaskComment } from '../models/index.js';
import { BaseRepository } from './base.repository.js';

export class TaskCommentRepository extends BaseRepository<ITaskComment> {
  constructor() {
    super(TaskComment);
  }

  async findByTaskId(taskId: string) {
    return this.findMany(
      { taskId: taskId as unknown as never },
      {
        populate: { path: 'authorId', select: 'firstName lastName employeeCode' },
        sort: { createdAt: -1 },
      }
    );
  }
}

export const taskCommentRepository = new TaskCommentRepository();
