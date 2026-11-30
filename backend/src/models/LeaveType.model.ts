import { Document, Schema, model } from 'mongoose';

export type LeaveUnit = 'days' | 'hours';
export type LeaveAccrualMethod = 'annual' | 'monthly' | 'quarterly' | 'manual';

export interface ILeaveType extends Document {
  name: string;
  code: string;
  description?: string;
  defaultDaysPerYear: number;
  monthlyAllocation: number;
  accrualMethod: LeaveAccrualMethod;
  maxAccumulation: number;
  carryForwardEnabled: boolean;
  isPaid: boolean;
  carryForwardLimit: number;
  minDuration: number;
  maxConsecutiveDays: number;
  halfDayAllowed: boolean;
  applicableCategories: string[];
  effectiveStartDate?: Date;
  effectiveEndDate?: Date;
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
    monthlyAllocation: {
      type: Number,
      default: 0,
      min: 0,
    },
    accrualMethod: {
      type: String,
      enum: ['annual', 'monthly', 'quarterly', 'manual'],
      default: 'annual',
    },
    maxAccumulation: {
      type: Number,
      default: 0,
      min: 0,
    },
    carryForwardEnabled: {
      type: Boolean,
      default: false,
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
    minDuration: {
      type: Number,
      default: 0.5,
      min: 0,
    },
    maxConsecutiveDays: {
      type: Number,
      default: 0,
      min: 0,
    },
    halfDayAllowed: {
      type: Boolean,
      default: true,
    },
    applicableCategories: {
      type: [String],
      default: ['all'],
    },
    effectiveStartDate: {
      type: Date,
    },
    effectiveEndDate: {
      type: Date,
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
