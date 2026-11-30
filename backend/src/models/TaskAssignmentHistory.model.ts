import { Document, Schema, Types, model } from 'mongoose';

export type TaskAssignmentAction =
  | 'assigned'
  | 'reassigned'
  | 'unassigned'
  | 'collaborator_added'
  | 'collaborator_removed';

/**
 * Permanent, append-only record of task assignment and collaborator changes.
 */
export interface ITaskAssignmentHistory extends Document {
  taskId: Types.ObjectId;
  projectId: Types.ObjectId;
  action: TaskAssignmentAction;
  previousAssigneeId?: Types.ObjectId | null;
  newAssigneeId?: Types.ObjectId | null;
  affectedEmployeeId?: Types.ObjectId;
  changedByUserId: Types.ObjectId;
  changedByEmployeeId?: Types.ObjectId;
  reason?: string;
  changedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const taskAssignmentHistorySchema = new Schema<ITaskAssignmentHistory>(
  {
    taskId: { type: Schema.Types.ObjectId, ref: 'Task', required: true },
    projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true },
    action: {
      type: String,
      enum: ['assigned', 'reassigned', 'unassigned', 'collaborator_added', 'collaborator_removed'],
      required: true,
    },
    previousAssigneeId: { type: Schema.Types.ObjectId, ref: 'Employee', default: null },
    newAssigneeId: { type: Schema.Types.ObjectId, ref: 'Employee', default: null },
    affectedEmployeeId: { type: Schema.Types.ObjectId, ref: 'Employee' },
    changedByUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    changedByEmployeeId: { type: Schema.Types.ObjectId, ref: 'Employee' },
    reason: { type: String, trim: true, maxlength: 500 },
    changedAt: { type: Date, required: true, default: Date.now },
  },
  {
    timestamps: true,
    collection: 'task_assignment_history',
  }
);

taskAssignmentHistorySchema.index({ taskId: 1, changedAt: -1 });
taskAssignmentHistorySchema.index({ projectId: 1, changedAt: -1 });
taskAssignmentHistorySchema.index({ changedByUserId: 1, changedAt: -1 });

const blockMutation = function () {
  throw new Error('Task assignment history is append-only and cannot be modified.');
};
taskAssignmentHistorySchema.pre(
  ['updateOne', 'updateMany', 'findOneAndUpdate', 'replaceOne', 'findOneAndReplace'],
  blockMutation
);
taskAssignmentHistorySchema.pre(['deleteOne', 'deleteMany', 'findOneAndDelete'], blockMutation);

export const TaskAssignmentHistory = model<ITaskAssignmentHistory>(
  'TaskAssignmentHistory',
  taskAssignmentHistorySchema
);
