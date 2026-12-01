import { z } from 'zod';
import { objectIdSchema, paginationQuerySchema } from './common.validator.js';

export const startTimerSchema = z.object({
  projectId: objectIdSchema,
  taskId: objectIdSchema.optional().nullable(),
  description: z.string().trim().max(500).optional().default(''),
  billable: z.boolean().optional().default(true),
  clientRequestId: z.string().trim().max(100).optional(),
});

export const stopTimerSchema = z.object({
  description: z.string().trim().max(500).optional(),
  billable: z.boolean().optional(),
  clientRequestId: z.string().trim().max(100).optional(),
});

export const createManualTimeEntrySchema = z
  .object({
    projectId: objectIdSchema,
    taskId: objectIdSchema.optional().nullable(),
    startTime: z.coerce.date(),
    endTime: z.coerce.date(),
    breakMinutes: z.number().int().min(0).max(480).optional().default(0),
    description: z.string().trim().min(2, 'Work description is required').max(500),
    billable: z.boolean().optional().default(true),
    clientRequestId: z.string().trim().max(100).optional(),
  })
  .refine((data) => data.endTime > data.startTime, {
    message: 'End time must be after start time',
    path: ['endTime'],
  });

export const updateTimeEntrySchema = z.object({
  projectId: objectIdSchema.optional(),
  taskId: objectIdSchema.optional().nullable(),
  startTime: z.coerce.date().optional(),
  endTime: z.coerce.date().optional(),
  breakMinutes: z.number().int().min(0).max(480).optional(),
  description: z.string().trim().min(2).max(500).optional(),
  billable: z.boolean().optional(),
  reason: z.string().trim().max(300).optional(),
});

export const reviewTimeEntrySchema = z
  .object({
    status: z.enum(['approved', 'rejected']),
    reason: z.string().trim().max(300).optional(),
  })
  .refine((data) => data.status !== 'rejected' || (data.reason && data.reason.length >= 2), {
    message: 'Rejection reason is required',
    path: ['reason'],
  });

export const listTimeEntriesQuerySchema = paginationQuerySchema.extend({
  scope: z.enum(['mine', 'team']).optional().default('mine'),
  employeeId: objectIdSchema.optional(),
  projectId: objectIdSchema.optional(),
  taskId: objectIdSchema.optional(),
  billable: z.enum(['true', 'false']).optional(),
  approvalStatus: z.enum(['pending', 'approved', 'rejected']).optional(),
  dateFrom: z.string().trim().optional(),
  dateTo: z.string().trim().optional(),
});
