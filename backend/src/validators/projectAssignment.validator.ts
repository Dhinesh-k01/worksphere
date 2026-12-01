import { z } from 'zod';
import { objectIdSchema, paginationQuerySchema } from './common.validator.js';

const ASSIGNMENT_STATUSES = ['planned', 'active', 'paused', 'completed', 'cancelled'] as const;

export const listAssignmentsQuerySchema = paginationQuerySchema.extend({
  projectId: objectIdSchema.optional(),
  employeeId: objectIdSchema.optional(),
  status: z.enum(ASSIGNMENT_STATUSES).optional(),
  upcomingDeadlineDays: z.coerce.number().int().min(1).max(365).optional(),
});

export const resourceCapacityQuerySchema = z.object({
  departmentId: objectIdSchema.optional(),
  utilizationStatus: z
    .enum(['over_allocated', 'optimal', 'under_utilized', 'unallocated'])
    .optional(),
  search: z.string().trim().max(100).optional(),
});

export const createAssignmentSchema = z
  .object({
    projectId: objectIdSchema,
    employeeId: objectIdSchema,
    assignedRole: z.string().trim().min(2, 'Assigned role is required').max(100),
    startDate: z.coerce.date(),
    expectedEndDate: z.coerce.date().optional().nullable(),
    allocationPercentage: z.number().min(1, 'Minimum 1%').max(200, 'Maximum 200%'),
    estimatedWorkingHours: z.number().nonnegative().optional(),
    responsibilities: z.string().trim().max(2000).optional().default(''),
    status: z.enum(ASSIGNMENT_STATUSES).optional().default('active'),
    allowOverAllocation: z.boolean().optional().default(true),
  })
  .refine((data) => !data.expectedEndDate || data.expectedEndDate >= data.startDate, {
    message: 'Expected end date cannot be earlier than start date',
    path: ['expectedEndDate'],
  });

export const updateAssignmentSchema = z.object({
  assignedRole: z.string().trim().min(2).max(100).optional(),
  startDate: z.coerce.date().optional(),
  expectedEndDate: z.coerce.date().optional().nullable(),
  actualEndDate: z.coerce.date().optional().nullable(),
  allocationPercentage: z.number().min(1).max(200).optional(),
  estimatedWorkingHours: z.number().nonnegative().optional(),
  responsibilities: z.string().trim().max(2000).optional(),
  status: z.enum(ASSIGNMENT_STATUSES).optional(),
  note: z.string().trim().max(500).optional(),
  allowOverAllocation: z.boolean().optional().default(true),
});
