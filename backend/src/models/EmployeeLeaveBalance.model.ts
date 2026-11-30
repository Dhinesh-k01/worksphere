import { Document, Schema, Types, model } from 'mongoose';

export interface IEmployeeLeaveBalance extends Document {
  employeeId: Types.ObjectId;
  leaveTypeId: Types.ObjectId;
  year: number;
  openingDays: number;
  allocatedDays: number;
  monthlyCreditedDays: number;
  usedDays: number;
  pendingDays: number;
  /** Units carried forward from the previous leave year. */
  carryForwardDays: number;
  /** Unit of every quantity on this record (days or hours). */
  unit: 'days' | 'hours';
  /** Bumped inside every balance-affecting transaction to serialize concurrent writers. */
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

const employeeLeaveBalanceSchema = new Schema<IEmployeeLeaveBalance>(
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
    year: {
      type: Number,
      required: true,
    },
    openingDays: {
      type: Number,
      default: 0,
      min: 0,
    },
    allocatedDays: {
      type: Number,
      required: true,
      min: 0,
    },
    monthlyCreditedDays: {
      type: Number,
      default: 0,
      min: 0,
    },
    usedDays: {
      type: Number,
      default: 0,
      min: 0,
    },
    pendingDays: {
      type: Number,
      default: 0,
      min: 0,
    },
    carryForwardDays: {
      type: Number,
      default: 0,
      min: 0,
    },
    unit: {
      type: String,
      enum: ['days', 'hours'],
      default: 'days',
    },
    version: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
    collection: 'employee_leave_balances',
  }
);

employeeLeaveBalanceSchema.index(
  { employeeId: 1, leaveTypeId: 1, year: 1 },
  { unique: true }
);
employeeLeaveBalanceSchema.index({ employeeId: 1, year: 1 });

export const EmployeeLeaveBalance = model<IEmployeeLeaveBalance>(
  'EmployeeLeaveBalance',
  employeeLeaveBalanceSchema
);
