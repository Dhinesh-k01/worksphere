import { z } from 'zod';
import { objectIdSchema, paginationQuerySchema } from './common.validator.js';

const timeSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Time must be in HH:mm format');

export const createLeaveRequestSchema = z.object({
  leaveTypeId: objectIdSchema,
  startDate: z.coerce.date(),
  endDate: z.coerce.date().optional(),
  startTime: timeSchema.optional(),
  endTime: timeSchema.optional(),
  reason: z.string().trim().min(3, 'Reason is required').max(1000),
});

export const reviewLeaveRequestSchema = z.object({
  comment: z.string().trim().max(500).optional(),
});

export const cancelLeaveRequestSchema = z
  .object({
    reason: z.string().trim().max(500).optional(),
  })
  .optional()
  .default({});

const yearSchema = z.coerce.number().int().min(2000).max(2100);

export const listLeaveRequestsQuerySchema = paginationQuerySchema.extend({
  employeeId: objectIdSchema.optional(),
  leaveTypeId: objectIdSchema.optional(),
  status: z.enum(['pending', 'approved', 'rejected', 'cancelled']).optional(),
  dateFrom: z.coerce.date().optional(),
  dateTo: z.coerce.date().optional(),
  year: yearSchema.optional(),
});

export const balanceYearQuerySchema = z.object({
  year: yearSchema.optional(),
});

export const employeeIdParamSchema = z.object({
  employeeId: objectIdSchema,
});

export const employeeLeaveHistoryQuerySchema = paginationQuerySchema.extend({
  year: yearSchema.optional(),
  leaveTypeId: objectIdSchema.optional(),
  status: z.enum(['pending', 'approved', 'rejected', 'cancelled']).optional(),
});

export const adjustBalanceSchema = z
  .object({
    allocated: z.number().min(0).max(1000).optional(),
    carryForward: z.number().min(0).max(1000).optional(),
    reason: z.string().trim().min(5, 'Provide a reason of at least 5 characters').max(500),
  })
  .refine((v) => v.allocated !== undefined || v.carryForward !== undefined, {
    message: 'Provide allocated and/or carryForward',
  });
