import { ITaskAttachment, TaskAttachment } from '../models/index.js';
import { BaseRepository } from './base.repository.js';

export class TaskAttachmentRepository extends BaseRepository<ITaskAttachment> {
  constructor() {
    super(TaskAttachment);
  }

  async findByTaskId(taskId: string) {
    return this.findMany(
      { taskId: taskId as unknown as never },
      {
        populate: { path: 'uploadedBy', select: 'firstName lastName employeeCode' },
        sort: { createdAt: -1 },
      }
    );
  }
}

export const taskAttachmentRepository = new TaskAttachmentRepository();
