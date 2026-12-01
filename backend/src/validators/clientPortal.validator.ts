import { z } from 'zod';
import { objectIdSchema, paginationQuerySchema } from './common.validator.js';

export const clientPortalQuerySchema = paginationQuerySchema.extend({
  clientId: objectIdSchema.optional(),
  projectId: objectIdSchema.optional(),
  status: z.string().trim().optional(),
});

export const createClientTicketSchema = z.object({
  clientId: objectIdSchema.optional(),
  projectId: objectIdSchema.optional().nullable(),
  category: z
    .enum(['general', 'bug', 'feature_request', 'access', 'billing', 'support', 'other'])
    .optional()
    .default('support'),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).optional().default('medium'),
  subject: z.string().trim().min(3, 'Subject is required').max(200),
  description: z.string().trim().min(5, 'Description is required').max(3000),
});

export const addClientCommentSchema = z.object({
  clientId: objectIdSchema.optional(),
  body: z.string().trim().min(1, 'Comment cannot be empty').max(2000),
});

export const provisionClientUserSchema = z.object({
  clientId: objectIdSchema,
  email: z.string().trim().email('Valid email required'),
  firstName: z.string().trim().min(1, 'First name is required').max(80),
  lastName: z.string().trim().max(80).optional().default(''),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128).optional(),
});
