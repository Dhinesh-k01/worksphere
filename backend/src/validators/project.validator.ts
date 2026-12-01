import { z } from 'zod';
import { objectIdSchema, paginationQuerySchema } from './common.validator.js';

const PROJECT_STATUSES = [
  'planning',
  'not_started',
  'active',
  'on_hold',
  'completed',
  'cancelled',
] as const;

export const createProjectSchema = z.object({
  name: z.string().trim().min(2, 'Project name is required').max(120),
  code: z.string().trim().min(2, 'Project code is required').max(30).toUpperCase(),
  description: z.string().trim().max(2000).optional().default(''),
  clientId: objectIdSchema.optional().nullable(),
  managerId: objectIdSchema,
  teamLeaderId: objectIdSchema.optional().nullable(),
  memberIds: z.array(objectIdSchema).optional().default([]),
  departmentId: objectIdSchema.optional().nullable(),
  startDate: z.coerce.date(),
  endDate: z.coerce.date().optional().nullable(),
  actualCompletionDate: z.coerce.date().optional().nullable(),
  budget: z.number().nonnegative().optional(),
  estimatedHours: z.number().nonnegative().optional(),
  technologyCategory: z.string().trim().max(100).optional().default(''),
  repositoryUrl: z
    .union([z.string().trim().url('Repository URL must be a valid URL'), z.literal('')])
    .optional(),
  excludeCancelledInProgress: z.boolean().optional().default(true),
  autoCompleteOn100: z.boolean().optional().default(false),
  priority: z.enum(['low', 'medium', 'high', 'critical']).optional().default('medium'),
  status: z.enum(PROJECT_STATUSES).optional().default('planning'),
  progress: z.number().min(0).max(100).optional().default(0),
});

export const updateProjectSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().max(2000).optional(),
  clientId: objectIdSchema.optional().nullable(),
  managerId: objectIdSchema.optional(),
  teamLeaderId: objectIdSchema.optional().nullable(),
  memberIds: z.array(objectIdSchema).optional(),
  departmentId: objectIdSchema.optional().nullable(),
  startDate: z.coerce.date().optional(),
  endDate: z.coerce.date().optional().nullable(),
  actualCompletionDate: z.coerce.date().optional().nullable(),
  budget: z.number().nonnegative().optional(),
  estimatedHours: z.number().nonnegative().optional(),
  technologyCategory: z.string().trim().max(100).optional(),
  repositoryUrl: z
    .union([z.string().trim().url('Repository URL must be a valid URL'), z.literal('')])
    .optional(),
  excludeCancelledInProgress: z.boolean().optional(),
  autoCompleteOn100: z.boolean().optional(),
  priority: z.enum(['low', 'medium', 'high', 'critical']).optional(),
  status: z.enum(PROJECT_STATUSES).optional(),
  progress: z.number().min(0).max(100).optional(),
});

export const addProjectAttachmentSchema = z.object({
  name: z.string().trim().min(1).max(120),
  url: z.string().trim().url('Valid attachment URL is required'),
  mimeType: z.string().trim().min(1).default('application/octet-stream'),
  sizeBytes: z.number().int().nonnegative().optional(),
});

export const listProjectsQuerySchema = paginationQuerySchema.extend({
  status: z.enum(PROJECT_STATUSES).optional(),
  delayed: z.enum(['true', 'false']).optional(),
  priority: z.enum(['low', 'medium', 'high', 'critical']).optional(),
  managerId: objectIdSchema.optional(),
  clientId: objectIdSchema.optional(),
  startDateFrom: z.coerce.date().optional(),
  startDateTo: z.coerce.date().optional(),
  endDateFrom: z.coerce.date().optional(),
  endDateTo: z.coerce.date().optional(),
});

export const createMilestoneSchema = z.object({
  title: z.string().trim().min(2, 'Milestone title is required').max(150),
  description: z.string().trim().max(1000).optional().default(''),
  dueDate: z.coerce.date(),
  status: z.enum(['pending', 'in_progress', 'completed', 'delayed']).optional().default('pending'),
  order: z.number().int().min(0).optional().default(0),
  clientVisible: z.boolean().optional().default(true),
});

export const updateMilestoneSchema = createMilestoneSchema.partial();

export const milestoneParamSchema = z.object({
  id: objectIdSchema,
  milestoneId: objectIdSchema,
});

export const addProjectMembersSchema = z.object({
  employeeIds: z.array(objectIdSchema).min(1, 'Select at least one employee').max(50),
});

export const removeProjectMemberParamSchema = z.object({
  id: objectIdSchema,
  employeeId: objectIdSchema,
});

export const eligibleMembersQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
});
