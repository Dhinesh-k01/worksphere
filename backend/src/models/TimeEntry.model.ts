import { Document, Schema, Types, model } from 'mongoose';

export type TimeEntrySource = 'timer' | 'manual';
export type TimeEntryApprovalStatus = 'pending' | 'approved' | 'rejected';

export interface ITimeEntryEditHistory {
  _id?: Types.ObjectId;
  action: 'created' | 'updated' | 'approved' | 'rejected';
  previousDurationMinutes?: number;
  newDurationMinutes?: number;
  previousDescription?: string;
  newDescription?: string;
  reason?: string;
  changedBy: Types.ObjectId;
  changedAt: Date;
}

export interface ITimeEntry extends Document {
  employeeId: Types.ObjectId;
  userId: Types.ObjectId;
  projectId: Types.ObjectId;
  taskId?: Types.ObjectId | null;
  dateKey: string;
  startTime: Date;
  endTime: Date;
  durationMinutes: number;
  breakMinutes: number;
  description: string;
  billable: boolean;
  entrySource: TimeEntrySource;
  approvalStatus: TimeEntryApprovalStatus;
  approvedBy?: Types.ObjectId | null;
  approvedAt?: Date | null;
  rejectionReason?: string;
  timesheetId?: Types.ObjectId | null;
  clientRequestId?: string;
  editHistory: ITimeEntryEditHistory[];
  createdAt: Date;
  updatedAt: Date;
}

const timeEntryEditHistorySchema = new Schema<ITimeEntryEditHistory>(
  {
    action: {
      type: String,
      enum: ['created', 'updated', 'approved', 'rejected'],
      required: true,
    },
    previousDurationMinutes: { type: Number },
    newDurationMinutes: { type: Number },
    previousDescription: { type: String },
    newDescription: { type: String },
    reason: { type: String, trim: true, default: '' },
    changedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    changedAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const timeEntrySchema = new Schema<ITimeEntry>(
  {
    employeeId: {
      type: Schema.Types.ObjectId,
      ref: 'Employee',
      required: true,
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
    dateKey: {
      type: String,
      required: true,
      trim: true,
    },
    startTime: {
      type: Date,
      required: true,
    },
    endTime: {
      type: Date,
      required: true,
    },
    durationMinutes: {
      type: Number,
      required: true,
      min: 1,
    },
    breakMinutes: {
      type: Number,
      min: 0,
      default: 0,
    },
    description: {
      type: String,
      required: true,
      trim: true,
    },
    billable: {
      type: Boolean,
      default: true,
    },
    entrySource: {
      type: String,
      enum: ['timer', 'manual'],
      required: true,
    },
    approvalStatus: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: 'pending',
    },
    approvedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    approvedAt: {
      type: Date,
      default: null,
    },
    rejectionReason: {
      type: String,
      trim: true,
      default: '',
    },
    timesheetId: {
      type: Schema.Types.ObjectId,
      default: null,
    },
    clientRequestId: {
      type: String,
      trim: true,
    },
    editHistory: {
      type: [timeEntryEditHistorySchema],
      default: [],
    },
  },
  {
    timestamps: true,
    collection: 'time_entries',
  }
);

timeEntrySchema.index({ employeeId: 1, startTime: -1 });
timeEntrySchema.index({ employeeId: 1, dateKey: 1 });
timeEntrySchema.index({ projectId: 1, dateKey: 1 });
timeEntrySchema.index({ approvalStatus: 1, employeeId: 1 });
timeEntrySchema.index({ timesheetId: 1 }, { sparse: true });
timeEntrySchema.index({ employeeId: 1, clientRequestId: 1 }, { unique: true, sparse: true });

export const TimeEntry = model<ITimeEntry>('TimeEntry', timeEntrySchema);
