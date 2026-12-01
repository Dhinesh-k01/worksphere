import { Document, Schema, Types, model } from 'mongoose';

export type TimesheetPeriodType = 'daily' | 'weekly' | 'monthly';
export type TimesheetStatus = 'draft' | 'submitted' | 'approved' | 'rejected' | 'resubmitted';

export interface ITimesheetProjectBreakdown {
  projectId: Types.ObjectId;
  projectName: string;
  projectCode: string;
  minutes: number;
  billableMinutes: number;
}

export interface ITimesheetApprovalHistoryEntry {
  _id?: Types.ObjectId;
  action: 'created' | 'submitted' | 'approved' | 'rejected' | 'resubmitted' | 'reopened';
  comment?: string;
  actorUserId: Types.ObjectId;
  actorAt: Date;
}

export interface ITimesheet extends Document {
  employeeId: Types.ObjectId;
  userId: Types.ObjectId;
  reportingManagerId?: Types.ObjectId | null;
  periodType: TimesheetPeriodType;
  periodStart: string;
  periodEnd: string;
  timeEntryIds: Types.ObjectId[];
  totalMinutes: number;
  billableMinutes: number;
  nonBillableMinutes: number;
  projectBreakdown: ITimesheetProjectBreakdown[];
  status: TimesheetStatus;
  submittedAt?: Date | null;
  reviewedBy?: Types.ObjectId | null;
  reviewedAt?: Date | null;
  rejectionReason?: string;
  notes?: string;
  approvalHistory: ITimesheetApprovalHistoryEntry[];
  createdAt: Date;
  updatedAt: Date;
}

const projectBreakdownSchema = new Schema<ITimesheetProjectBreakdown>(
  {
    projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true },
    projectName: { type: String, required: true, trim: true },
    projectCode: { type: String, required: true, trim: true },
    minutes: { type: Number, min: 0, required: true },
    billableMinutes: { type: Number, min: 0, required: true },
  },
  { _id: false }
);

const approvalHistorySchema = new Schema<ITimesheetApprovalHistoryEntry>(
  {
    action: {
      type: String,
      enum: ['created', 'submitted', 'approved', 'rejected', 'resubmitted', 'reopened'],
      required: true,
    },
    comment: { type: String, trim: true, default: '' },
    actorUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    actorAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const timesheetSchema = new Schema<ITimesheet>(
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
    reportingManagerId: {
      type: Schema.Types.ObjectId,
      ref: 'Employee',
      default: null,
    },
    periodType: {
      type: String,
      enum: ['daily', 'weekly', 'monthly'],
      required: true,
    },
    periodStart: {
      type: String,
      required: true,
      trim: true,
    },
    periodEnd: {
      type: String,
      required: true,
      trim: true,
    },
    timeEntryIds: [
      {
        type: Schema.Types.ObjectId,
        ref: 'TimeEntry',
      },
    ],
    totalMinutes: {
      type: Number,
      min: 0,
      default: 0,
    },
    billableMinutes: {
      type: Number,
      min: 0,
      default: 0,
    },
    nonBillableMinutes: {
      type: Number,
      min: 0,
      default: 0,
    },
    projectBreakdown: {
      type: [projectBreakdownSchema],
      default: [],
    },
    status: {
      type: String,
      enum: ['draft', 'submitted', 'approved', 'rejected', 'resubmitted'],
      default: 'draft',
    },
    submittedAt: {
      type: Date,
      default: null,
    },
    reviewedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
    rejectionReason: {
      type: String,
      trim: true,
      default: '',
    },
    notes: {
      type: String,
      trim: true,
      default: '',
    },
    approvalHistory: {
      type: [approvalHistorySchema],
      default: [],
    },
  },
  {
    timestamps: true,
    collection: 'timesheets',
  }
);

timesheetSchema.index(
  { employeeId: 1, periodType: 1, periodStart: 1, periodEnd: 1 },
  { unique: true }
);
timesheetSchema.index({ status: 1, reportingManagerId: 1 });
timesheetSchema.index({ employeeId: 1, status: 1 });

export const Timesheet = model<ITimesheet>('Timesheet', timesheetSchema);
