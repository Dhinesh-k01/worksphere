import { z } from 'zod';
import { objectIdSchema, paginationQuerySchema } from './common.validator.js';

export const checkInSchema = z.object({
  notes: z.string().trim().max(300).optional(),
});

const eodText = z.string().trim().max(2000, 'Keep each EOD field under 2000 characters').optional();

export const checkOutSchema = z.object({
  notes: z.string().trim().max(300).optional(),
  eod: z
    .object({
      workCompleted: eodText,
      currentProgress: eodText,
      pendingWork: eodText,
      blockers: eodText,
      additionalComments: eodText,
    })
    .optional(),
});

export const listAttendanceQuerySchema = paginationQuerySchema.extend({
  employeeId: objectIdSchema.optional(),
  departmentId: objectIdSchema.optional(),
  dateKey: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'dateKey must be YYYY-MM-DD')
    .optional(),
  dateFrom: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'dateFrom must be YYYY-MM-DD')
    .optional(),
  dateTo: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'dateTo must be YYYY-MM-DD')
    .optional(),
  month: z
    .string()
    .regex(/^\d{4}-\d{2}$/, 'month must be YYYY-MM')
    .optional(),
  status: z.enum(['present', 'late', 'half_day', 'absent', 'missing_checkout']).optional(),
});
