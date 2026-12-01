import { z } from 'zod';
import { objectIdSchema, paginationQuerySchema } from './common.validator.js';

const TICKET_CATEGORIES = [
  'bug',
  'feature',
  'support',
  'access',
  'billing',
  'infrastructure',
  'other',
] as const;

const TICKET_PRIORITIES = ['low', 'medium', 'high', 'critical'] as const;

const TICKET_STATUSES = [
  'open',
  'assigned',
  'in_progress',
  'waiting_for_response',
  'on_hold',
  'resolved',
  'closed',
  'reopened',
] as const;

const TICKET_VIEWS = [
  'my',
  'assigned',
  'project',
  'client',
  'overdue',
  'resolved',
  'all',
] as const;

export const listTicketsQuerySchema = paginationQuerySchema.extend({
  view: z.enum(TICKET_VIEWS).optional().default('my'),
  status: z.enum(TICKET_STATUSES).optional(),
  priority: z.enum(TICKET_PRIORITIES).optional(),
  category: z.enum(TICKET_CATEGORIES).optional(),
  projectId: objectIdSchema.optional(),
  clientId: objectIdSchema.optional(),
});

export const createTicketSchema = z.object({
  subject: z.string().trim().min(3, 'Subject is required').max(200),
  description: z.string().trim().min(5, 'Description is required').max(4000),
  category: z.enum(TICKET_CATEGORIES).optional().default('support'),
  priority: z.enum(TICKET_PRIORITIES).optional().default('medium'),
  projectId: objectIdSchema.optional().nullable(),
  clientId: objectIdSchema.optional().nullable(),
  dueDate: z.coerce.date().optional().nullable(),
  assignedEmployeeId: objectIdSchema.optional().nullable(),
  assignedTeam: z.string().trim().max(100).optional(),
});

export const updateTicketSchema = z.object({
  subject: z.string().trim().min(3).max(200).optional(),
  description: z.string().trim().min(5).max(4000).optional(),
  category: z.enum(TICKET_CATEGORIES).optional(),
  priority: z.enum(TICKET_PRIORITIES).optional(),
  status: z.enum(TICKET_STATUSES).optional(),
  dueDate: z.coerce.date().optional().nullable(),
  resolutionDetails: z.string().trim().max(2000).optional(),
  note: z.string().trim().max(500).optional(),
});

export const assignTicketSchema = z.object({
  assignedEmployeeId: objectIdSchema.nullable(),
  assignedTeam: z.string().trim().max(100).optional(),
  note: z.string().trim().max(500).optional(),
});

export const escalateTicketSchema = z.object({
  reason: z.string().trim().min(3, 'Escalation reason is required').max(500),
});

export const addTicketCommentSchema = z.object({
  body: z.string().trim().min(1, 'Comment cannot be empty').max(2000),
  isInternal: z.boolean().optional().default(false),
});
