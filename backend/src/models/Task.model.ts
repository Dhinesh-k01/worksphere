import { Document, Schema, Types, model } from 'mongoose';

export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';
export type TaskStatus = 'todo' | 'in_progress' | 'in_review' | 'completed';
export const TASK_STATUSES: TaskStatus[] = ['todo', 'in_progress', 'in_review', 'completed'];

export interface ITask extends Document {
  title: string;
  description?: string;
  projectId: Types.ObjectId;
  assigneeId?: Types.ObjectId;
  reporterId: Types.ObjectId;
  createdBy?: Types.ObjectId;
  assignedBy?: Types.ObjectId;
  taskManagerId?: Types.ObjectId;
  collaboratorIds: Types.ObjectId[];
  priority: TaskPriority;
  status: TaskStatus;
  dueDate?: Date;
  completedAt?: Date;
  estimatedHours?: number;
  actualHours?: number;
  tags: string[];
  createdAt: Date;
  updatedAt: Date;
}

const taskSchema = new Schema<ITask>(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      default: '',
      trim: true,
    },
    projectId: {
      type: Schema.Types.ObjectId,
      ref: 'Project',
      required: true,
    },
    assigneeId: {
      type: Schema.Types.ObjectId,
      ref: 'Employee',
    },
    reporterId: {
      type: Schema.Types.ObjectId,
      ref: 'Employee',
      required: true,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    assignedBy: {
      type: Schema.Types.ObjectId,
      ref: 'Employee',
    },
    taskManagerId: {
      type: Schema.Types.ObjectId,
      ref: 'Employee',
    },
    collaboratorIds: [
      {
        type: Schema.Types.ObjectId,
        ref: 'Employee',
      },
    ],
    priority: {
      type: String,
      enum: ['low', 'medium', 'high', 'urgent'],
      default: 'medium',
    },
    status: {
      type: String,
      enum: ['todo', 'in_progress', 'in_review', 'completed'],
      default: 'todo',
    },
    dueDate: {
      type: Date,
    },
    completedAt: {
      type: Date,
    },
    estimatedHours: {
      type: Number,
      min: 0,
    },
    actualHours: {
      type: Number,
      min: 0,
    },
    tags: {
      type: [String],
      default: [],
    },
  },
  {
    timestamps: true,
    collection: 'tasks',
  }
);

taskSchema.index({ projectId: 1, status: 1 });
taskSchema.index({ assigneeId: 1, status: 1 });
taskSchema.index({ dueDate: 1, status: 1 });
taskSchema.index({ priority: 1, status: 1 });
taskSchema.index({ reporterId: 1, status: 1 });
taskSchema.index({ assigneeId: 1, completedAt: -1 });
taskSchema.index({ assignedBy: 1 }, { sparse: true });
taskSchema.index({ createdBy: 1 }, { sparse: true });
taskSchema.index({ collaboratorIds: 1 });

export const Task = model<ITask>('Task', taskSchema);
