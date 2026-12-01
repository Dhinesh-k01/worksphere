import { Document, Schema, Types, model } from 'mongoose';

export type ReimbursementCategory =
  | 'travel'
  | 'food'
  | 'accommodation'
  | 'transport'
  | 'internet'
  | 'office_supplies'
  | 'other';

export type ReimbursementStatus =
  | 'draft'
  | 'submitted'
  | 'under_review'
  | 'approved'
  | 'rejected'
  | 'paid';

export type ReimbursementPaymentStatus = 'unpaid' | 'processing' | 'paid';

export interface IReimbursementHistoryEntry {
  _id?: Types.ObjectId;
  action: string;
  comment?: string;
  actorUserId: Types.ObjectId;
  actorAt: Date;
}

export interface IReimbursement extends Document {
  reimbursementId: string;
  employeeId: Types.ObjectId;
  userId: Types.ObjectId;
  category: ReimbursementCategory;
  projectId?: Types.ObjectId | null;
  expenseDate: Date;
  amount: number;
  currency: string;
  description: string;
  receiptUrl?: string;
  receiptS3Key?: string;
  submittedAt?: Date | null;
  status: ReimbursementStatus;
  approverUserId?: Types.ObjectId | null;
  approvedAt?: Date | null;
  rejectionReason?: string;
  paymentStatus: ReimbursementPaymentStatus;
  paymentReference?: string;
  paidAt?: Date | null;
  paidByUserId?: Types.ObjectId | null;
  approvalHistory: IReimbursementHistoryEntry[];
  createdAt: Date;
  updatedAt: Date;
}

const historySchema = new Schema<IReimbursementHistoryEntry>(
  {
    action: { type: String, required: true, trim: true },
    comment: { type: String, trim: true, default: '' },
    actorUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    actorAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const reimbursementSchema = new Schema<IReimbursement>(
  {
    reimbursementId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },
    employeeId: { type: Schema.Types.ObjectId, ref: 'Employee', required: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    category: {
      type: String,
      enum: [
        'travel',
        'food',
        'accommodation',
        'transport',
        'internet',
        'office_supplies',
        'other',
      ],
      required: true,
    },
    projectId: { type: Schema.Types.ObjectId, ref: 'Project', default: null },
    expenseDate: { type: Date, required: true },
    amount: { type: Number, required: true, min: 0.01 },
    currency: { type: String, trim: true, uppercase: true, default: 'INR' },
    description: { type: String, required: true, trim: true },
    receiptUrl: { type: String, trim: true, default: '' },
    receiptS3Key: { type: String, trim: true, default: '' },
    submittedAt: { type: Date, default: null },
    status: {
      type: String,
      enum: ['draft', 'submitted', 'under_review', 'approved', 'rejected', 'paid'],
      default: 'draft',
    },
    approverUserId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    approvedAt: { type: Date, default: null },
    rejectionReason: { type: String, trim: true, default: '' },
    paymentStatus: {
      type: String,
      enum: ['unpaid', 'processing', 'paid'],
      default: 'unpaid',
    },
    paymentReference: { type: String, trim: true, default: '' },
    paidAt: { type: Date, default: null },
    paidByUserId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    approvalHistory: { type: [historySchema], default: [] },
  },
  {
    timestamps: true,
    collection: 'reimbursements',
  }
);

reimbursementSchema.index({ employeeId: 1, status: 1 });
reimbursementSchema.index({ status: 1, paymentStatus: 1 });
reimbursementSchema.index({ projectId: 1, expenseDate: -1 });

export const Reimbursement = model<IReimbursement>('Reimbursement', reimbursementSchema);
