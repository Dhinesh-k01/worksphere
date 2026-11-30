import { z } from 'zod';
import { objectIdSchema, paginationQuerySchema } from './common.validator.js';

export const createTaskSchema = z.object({
  title: z.string().trim().min(2, 'Task title is required').max(160),
  description: z.string().trim().max(2000).optional().default(''),
  projectId: objectIdSchema,
  assigneeId: objectIdSchema.optional().nullable(),
  reporterId: objectIdSchema.optional(),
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
  priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
  status: z.enum(['todo', 'in_progress', 'in_review', 'completed']).optional(),
  dueDate: z.coerce.date().optional().nullable(),
  estimatedHours: z.number().nonnegative().optional(),
  actualHours: z.number().nonnegative().optional(),
  tags: z.array(z.string().trim().min(1)).optional(),
});

export const updateTaskStatusSchema = z.object({
  status: z.enum(['todo', 'in_progress', 'in_review', 'completed']),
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
