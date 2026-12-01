import { z } from 'zod';
import { objectIdSchema, paginationQuerySchema } from './common.validator.js';

const CATEGORIES = [
  'travel',
  'food',
  'accommodation',
  'transport',
  'internet',
  'office_supplies',
  'other',
] as const;

const STATUSES = ['draft', 'submitted', 'under_review', 'approved', 'rejected', 'paid'] as const;

export const listReimbursementsQuerySchema = paginationQuerySchema.extend({
  scope: z.enum(['mine', 'team']).optional().default('mine'),
  status: z.enum(STATUSES).optional(),
  category: z.enum(CATEGORIES).optional(),
  projectId: objectIdSchema.optional(),
  employeeId: objectIdSchema.optional(),
});

export const createReimbursementSchema = z.object({
  category: z.enum(CATEGORIES),
  projectId: objectIdSchema.optional().nullable(),
  expenseDate: z.coerce.date(),
  amount: z.number().positive('Amount must be greater than 0'),
  currency: z.string().trim().min(3).max(5).optional().default('INR'),
  description: z.string().trim().min(3, 'Description is required').max(1000),
  receiptUrl: z.union([z.string().trim().url('Valid receipt URL required'), z.literal('')]).optional(),
  receiptS3Key: z.string().trim().max(500).optional(),
  submitImmediately: z.boolean().optional().default(true),
});

export const reviewReimbursementSchema = z
  .object({
    status: z.enum(['under_review', 'approved', 'rejected']),
    comment: z.string().trim().max(500).optional(),
  })
  .refine((d) => d.status !== 'rejected' || (d.comment && d.comment.length >= 2), {
    message: 'Rejection reason is required',
    path: ['comment'],
  });

export const payReimbursementSchema = z.object({
  paymentReference: z.string().trim().min(2, 'Payment reference is required').max(120),
});
