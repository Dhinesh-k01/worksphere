import { Document, Schema, Types, model } from 'mongoose';
import type { TaskStatus } from './Task.model.js';

/**
 * Permanent, append-only record of every task status transition.
 * Update and delete operations are blocked at the model level so history can
 * never be overwritten through application code.
 */
export interface ITaskStatusHistory extends Document {
  taskId: Types.ObjectId;
  projectId: Types.ObjectId;
  changedByUserId: Types.ObjectId;
  changedByEmployeeId?: Types.ObjectId;
  /** null for the initial entry recorded when the task is created. */
  previousStatus: TaskStatus | null;
  newStatus: TaskStatus;
  reason: string;
  changedAt: Date;
  additionalMetadata?: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}

const STATUS_ENUM = ['todo', 'in_progress', 'in_review', 'completed'];

const taskStatusHistorySchema = new Schema<ITaskStatusHistory>(
  {
    taskId: { type: Schema.Types.ObjectId, ref: 'Task', required: true },
    projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true },
    changedByUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    changedByEmployeeId: { type: Schema.Types.ObjectId, ref: 'Employee' },
    previousStatus: { type: String, enum: [...STATUS_ENUM, null], default: null },
    newStatus: { type: String, enum: STATUS_ENUM, required: true },
    reason: { type: String, required: true, trim: true, minlength: 3, maxlength: 500 },
    changedAt: { type: Date, required: true, default: Date.now },
    additionalMetadata: { type: Schema.Types.Mixed, default: undefined },
  },
  {
    timestamps: true,
    collection: 'task_status_history',
  }
);

taskStatusHistorySchema.index({ taskId: 1, changedAt: -1 });
taskStatusHistorySchema.index({ projectId: 1, changedAt: -1 });
taskStatusHistorySchema.index({ changedByUserId: 1, changedAt: -1 });

const blockMutation = function () {
  throw new Error('Task status history is append-only and cannot be modified.');
};
taskStatusHistorySchema.pre(
  ['updateOne', 'updateMany', 'findOneAndUpdate', 'replaceOne', 'findOneAndReplace'],
  blockMutation
);
taskStatusHistorySchema.pre(['deleteOne', 'deleteMany', 'findOneAndDelete'], blockMutation);

export const TaskStatusHistory = model<ITaskStatusHistory>(
  'TaskStatusHistory',
  taskStatusHistorySchema
);
