import { Document, Schema, Types, model } from 'mongoose';

export type ActiveTimerStatus = 'running' | 'paused';

export interface IActiveTimer extends Document {
  employeeId: Types.ObjectId;
  userId: Types.ObjectId;
  projectId: Types.ObjectId;
  taskId?: Types.ObjectId | null;
  description: string;
  billable: boolean;
  startedAt: Date;
  status: ActiveTimerStatus;
  pausedAt?: Date | null;
  accumulatedBreakSeconds: number;
  lastResumedAt: Date;
  clientRequestId?: string;
  createdAt: Date;
  updatedAt: Date;
}

const activeTimerSchema = new Schema<IActiveTimer>(
  {
    employeeId: {
      type: Schema.Types.ObjectId,
      ref: 'Employee',
      required: true,
      unique: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    projectId: {
      type: Schema.Types.ObjectId,
      ref: 'Project',
      required: true,
    },
    taskId: {
      type: Schema.Types.ObjectId,
      ref: 'Task',
      default: null,
    },
    description: {
      type: String,
      trim: true,
      default: '',
    },
    billable: {
      type: Boolean,
      default: true,
    },
    startedAt: {
      type: Date,
      required: true,
    },
    status: {
      type: String,
      enum: ['running', 'paused'],
      default: 'running',
    },
    pausedAt: {
      type: Date,
      default: null,
    },
    accumulatedBreakSeconds: {
      type: Number,
      min: 0,
      default: 0,
    },
    lastResumedAt: {
      type: Date,
      required: true,
    },
    clientRequestId: {
      type: String,
      trim: true,
    },
  },
  {
    timestamps: true,
    collection: 'active_timers',
  }
);

activeTimerSchema.index({ userId: 1 });

export const ActiveTimer = model<IActiveTimer>('ActiveTimer', activeTimerSchema);
