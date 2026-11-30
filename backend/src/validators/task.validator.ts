import { z } from 'zod';
import { objectIdSchema, paginationQuerySchema } from './common.validator.js';

export const createTaskSchema = z.object({
  title: z.string().trim().min(2, 'Task title is required').max(160),
  description: z.string().trim().max(2000).optional().default(''),
  projectId: objectIdSchema,
  assigneeId: objectIdSchema.optional().nullable(),
  reporterId: objectIdSchema.optional(),
  taskManagerId: objectIdSchema.optional().nullable(),
  collaboratorIds: z.array(objectIdSchema).optional().default([]),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).optional().default('medium'),
  status: z
    .enum(['todo', 'in_progress', 'in_review', 'completed'])
    .optional()
    .default('todo'),
  dueDate: z.coerce.date().optional().nullable(),
  estimatedHours: z.number().nonnegative().optional(),
  tags: z.array(z.string().trim().min(1)).optional().default([]),
});

export const updateTaskSchema = z.object({
  title: z.string().trim().min(2).max(160).optional(),
  description: z.string().trim().max(2000).optional(),
  assigneeId: objectIdSchema.optional().nullable(),
  assignedBy: objectIdSchema.optional().nullable(),
  taskManagerId: objectIdSchema.optional().nullable(),
  collaboratorIds: z.array(objectIdSchema).optional(),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
  status: z.enum(['todo', 'in_progress', 'in_review', 'completed']).optional(),
  dueDate: z.coerce.date().optional().nullable(),
  estimatedHours: z.number().nonnegative().optional(),
  actualHours: z.number().nonnegative().optional(),
  tags: z.array(z.string().trim().min(1)).optional(),
  reassignmentReason: z.string().trim().max(500).optional(),
});

export const addTaskCollaboratorSchema = z.object({
  employeeId: objectIdSchema,
  reason: z.string().trim().max(500).optional(),
});

export const taskCollaboratorParamSchema = z.object({
  id: objectIdSchema,
  employeeId: objectIdSchema,
});

const taskStatusEnum = z.enum(['todo', 'in_progress', 'in_review', 'completed']);

export const updateTaskStatusSchema = z.object({
  status: taskStatusEnum,
  reason: z
    .string({ error: 'A reason is required for every status change' })
    .trim()
    .min(10, 'Reason must be at least 10 characters')
    .max(500, 'Reason must be at most 500 characters'),
  /** Status the client believed the task was in; mismatch returns 409. */
  expectedStatus: taskStatusEnum.optional(),
});

export const addTaskCommentSchema = z.object({
  content: z.string().trim().min(1, 'Comment cannot be empty').max(2000),
});

export const addTaskAttachmentSchema = z.object({
  fileName: z.string().trim().min(1).max(160),
  fileUrl: z.string().trim().url('Valid file URL is required'),
  mimeType: z.string().trim().min(1).default('application/octet-stream'),
  sizeBytes: z.number().int().nonnegative().optional(),
});

export const listTasksQuerySchema = paginationQuerySchema.extend({
  projectId: objectIdSchema.optional(),
  assigneeId: objectIdSchema.optional(),
  status: z.enum(['todo', 'in_progress', 'in_review', 'completed']).optional(),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
  overdue: z.enum(['true', 'false']).optional(),
  dueDateFrom: z.coerce.date().optional(),
  dueDateTo: z.coerce.date().optional(),
});
