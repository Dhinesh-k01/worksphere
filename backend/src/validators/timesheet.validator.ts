import { z } from 'zod';
import { objectIdSchema, paginationQuerySchema } from './common.validator.js';

const PERIOD_TYPES = ['daily', 'weekly', 'monthly'] as const;
const TIMESHEET_STATUSES = ['draft', 'submitted', 'approved', 'rejected', 'resubmitted'] as const;

export const generateTimesheetSchema = z.object({
  periodType: z.enum(PERIOD_TYPES),
  anchorDateKey: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD')
    .optional(),
});

export const submitTimesheetSchema = z.object({
  notes: z.string().trim().max(1000).optional(),
});

export const reviewTimesheetSchema = z
  .object({
    status: z.enum(['approved', 'rejected']),
    comment: z.string().trim().max(500).optional(),
  })
  .refine((d) => d.status !== 'rejected' || (d.comment && d.comment.length >= 2), {
    message: 'Rejection reason is required',
    path: ['comment'],
  });

export const reopenTimesheetSchema = z.object({
  reason: z.string().trim().min(2, 'Adjustment reason is required').max(500),
});

export const listTimesheetsQuerySchema = paginationQuerySchema.extend({
  scope: z.enum(['mine', 'team']).optional().default('mine'),
  periodType: z.enum(PERIOD_TYPES).optional(),
  status: z.enum(TIMESHEET_STATUSES).optional(),
  employeeId: objectIdSchema.optional(),
});
