import { Document, Schema, Types, model } from 'mongoose';

/**
 * Append-only ledger of every change to an employee leave balance.
 * The unique idempotencyKey guarantees one ledger entry (and therefore one
 * balance mutation) per logical event, e.g. `deduct:<leaveRequestId>`.
 */
export type LeaveBalanceTransactionType =
  | 'allocate'
  | 'monthly_credit'
  | 'annual_credit'
  | 'carry_forward'
  | 'reserve'
  | 'release'
  | 'deduct'
  | 'restore'
  | 'adjust'
  | 'expiry';

export interface ILeaveBalanceTransaction extends Document {
  employeeId: Types.ObjectId;
  leaveTypeId: Types.ObjectId;
  balanceId: Types.ObjectId;
  year: number;
  leaveRequestId?: Types.ObjectId;
  type: LeaveBalanceTransactionType;
  unit: 'days' | 'hours';
  amount: number;
  balanceAfter: {
    allocated: number;
    carryForward: number;
    used: number;
    pending: number;
  };
  actorUserId?: Types.ObjectId;
  reason?: string;
  idempotencyKey: string;
  createdAt: Date;
  updatedAt: Date;
}

const leaveBalanceTransactionSchema = new Schema<ILeaveBalanceTransaction>(
  {
    employeeId: { type: Schema.Types.ObjectId, ref: 'Employee', required: true },
    leaveTypeId: { type: Schema.Types.ObjectId, ref: 'LeaveType', required: true },
    balanceId: {
      type: Schema.Types.ObjectId,
      ref: 'EmployeeLeaveBalance',
      required: true,
    },
    year: { type: Number, required: true },
    leaveRequestId: { type: Schema.Types.ObjectId, ref: 'LeaveRequest' },
    type: {
      type: String,
      enum: [
        'allocate',
        'monthly_credit',
        'annual_credit',
        'carry_forward',
        'reserve',
        'release',
        'deduct',
        'restore',
        'adjust',
        'expiry',
      ],
      required: true,
    },
    unit: { type: String, enum: ['days', 'hours'], default: 'days' },
    amount: { type: Number, required: true },
    balanceAfter: {
      allocated: { type: Number, default: 0 },
      carryForward: { type: Number, default: 0 },
      used: { type: Number, default: 0 },
      pending: { type: Number, default: 0 },
    },
    actorUserId: { type: Schema.Types.ObjectId, ref: 'User' },
    reason: { type: String, trim: true, maxlength: 500 },
    idempotencyKey: { type: String, required: true, trim: true },
  },
  {
    timestamps: true,
    collection: 'leave_balance_transactions',
  }
);

leaveBalanceTransactionSchema.index({ idempotencyKey: 1 }, { unique: true });
leaveBalanceTransactionSchema.index({ employeeId: 1, year: 1, createdAt: -1 });
leaveBalanceTransactionSchema.index({ balanceId: 1, createdAt: -1 });
leaveBalanceTransactionSchema.index({ leaveRequestId: 1 }, { sparse: true });

export const LeaveBalanceTransaction = model<ILeaveBalanceTransaction>(
  'LeaveBalanceTransaction',
  leaveBalanceTransactionSchema
);
