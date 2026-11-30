import { Document, Schema, model } from 'mongoose';

export type LeaveUnit = 'days' | 'hours';

export interface ILeaveType extends Document {
  name: string;
  code: string;
  description?: string;
  defaultDaysPerYear: number;
  isPaid: boolean;
  carryForwardLimit: number;
  /** Unit in which allocations and balances are tracked for this leave type. */
  unit: LeaveUnit;
  /** When true, approvals may take the balance below zero. */
  allowNegativeBalance: boolean;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const leaveTypeSchema = new Schema<ILeaveType>(
  {
    name: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    code: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },
    description: {
      type: String,
      default: '',
      trim: true,
    },
    defaultDaysPerYear: {
      type: Number,
      required: true,
      min: 0,
    },
    isPaid: {
      type: Boolean,
      default: true,
    },
    carryForwardLimit: {
      type: Number,
      default: 0,
      min: 0,
    },
    unit: {
      type: String,
      enum: ['days', 'hours'],
      default: 'days',
    },
    allowNegativeBalance: {
      type: Boolean,
      default: false,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
    collection: 'leave_types',
  }
);

leaveTypeSchema.index({ isActive: 1 });

export const LeaveType = model<ILeaveType>('LeaveType', leaveTypeSchema);
