import { z } from 'zod';
import { objectIdSchema, paginationQuerySchema } from './common.validator.js';

export const createLeaveRequestSchema = z.object({
  leaveTypeId: objectIdSchema,
  startDate: z.coerce.date(),
  endDate: z.coerce.date(),
  reason: z.string().trim().min(3, 'Reason is required').max(1000),
});

export const reviewLeaveRequestSchema = z.object({
  comment: z.string().trim().max(500).optional(),
});

export const listLeaveRequestsQuerySchema = paginationQuerySchema.extend({
  employeeId: objectIdSchema.optional(),
  leaveTypeId: objectIdSchema.optional(),
  status: z.enum(['pending', 'approved', 'rejected', 'cancelled']).optional(),
  dateFrom: z.coerce.date().optional(),
  dateTo: z.coerce.date().optional(),
});
