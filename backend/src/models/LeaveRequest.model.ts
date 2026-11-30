import { Document, Schema, Types, model } from 'mongoose';

export type LeaveRequestStatus = 'pending' | 'approved' | 'rejected' | 'cancelled';

export interface ILeaveRequest extends Document {
  employeeId: Types.ObjectId;
  leaveTypeId: Types.ObjectId;
  startDate: Date;
  endDate: Date;
  totalDays: number;
  /** Unit of the request; hour-based types (e.g. Permission) use totalHours. */
  unit: 'days' | 'hours';
  totalHours?: number;
  /** HH:mm org-local window for hour-based requests. */
  startTime?: string;
  endTime?: string;
  /** Leave year whose balance this request draws from. */
  balanceYear?: number;
  reason: string;
  status: LeaveRequestStatus;
  reviewerId?: Types.ObjectId;
  /** User who approved/rejected (set even when the reviewer has no employee profile). */
  reviewedByUserId?: Types.ObjectId;
  reviewedAt?: Date;
  reviewComment?: string;
  cancelledAt?: Date;
  cancelledByUserId?: Types.ObjectId;
  cancellationReason?: string;
  createdAt: Date;
  updatedAt: Date;
}

const leaveRequestSchema = new Schema<ILeaveRequest>(
  {
    employeeId: {
      type: Schema.Types.ObjectId,
      ref: 'Employee',
      required: true,
    },
    leaveTypeId: {
      type: Schema.Types.ObjectId,
      ref: 'LeaveType',
      required: true,
    },
    startDate: {
      type: Date,
      required: true,
    },
    endDate: {
      type: Date,
      required: true,
    },
    totalDays: {
      type: Number,
      required: true,
      min: 0,
    },
    unit: {
      type: String,
      enum: ['days', 'hours'],
      default: 'days',
    },
    totalHours: {
      type: Number,
      min: 0,
    },
    startTime: {
      type: String,
      match: /^([01]\d|2[0-3]):[0-5]\d$/,
    },
    endTime: {
      type: String,
      match: /^([01]\d|2[0-3]):[0-5]\d$/,
    },
    balanceYear: {
      type: Number,
    },
    reason: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000,
    },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected', 'cancelled'],
      default: 'pending',
    },
    reviewerId: {
      type: Schema.Types.ObjectId,
      ref: 'Employee',
    },
    reviewedByUserId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    reviewedAt: {
      type: Date,
    },
    reviewComment: {
      type: String,
      trim: true,
    },
    cancelledAt: {
      type: Date,
    },
    cancelledByUserId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    cancellationReason: {
      type: String,
      trim: true,
      maxlength: 500,
    },
  },
  {
    timestamps: true,
    collection: 'leave_requests',
  }
);

leaveRequestSchema.index({ employeeId: 1, status: 1 });
leaveRequestSchema.index({ employeeId: 1, startDate: 1, endDate: 1 });
leaveRequestSchema.index({ status: 1, createdAt: -1 });
leaveRequestSchema.index({ employeeId: 1, leaveTypeId: 1, startDate: -1 });

export const LeaveRequest = model<ILeaveRequest>('LeaveRequest', leaveRequestSchema);
