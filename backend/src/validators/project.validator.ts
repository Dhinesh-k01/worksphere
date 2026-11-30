import { z } from 'zod';
import { objectIdSchema, paginationQuerySchema } from './common.validator.js';

export const createProjectSchema = z.object({
  name: z.string().trim().min(2, 'Project name is required').max(120),
  code: z.string().trim().min(2, 'Project code is required').max(30).toUpperCase(),
  description: z.string().trim().max(2000).optional().default(''),
  managerId: objectIdSchema,
  teamLeaderId: objectIdSchema.optional().nullable(),
  memberIds: z.array(objectIdSchema).optional().default([]),
  departmentId: objectIdSchema.optional().nullable(),
  startDate: z.coerce.date(),
  endDate: z.coerce.date().optional().nullable(),
  budget: z.number().nonnegative().optional(),
  priority: z.enum(['low', 'medium', 'high', 'critical']).optional().default('medium'),
  status: z
    .enum(['planning', 'active', 'on_hold', 'completed', 'cancelled'])
    .optional()
    .default('planning'),
  progress: z.number().min(0).max(100).optional().default(0),
});

export const updateProjectSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().max(2000).optional(),
  managerId: objectIdSchema.optional(),
  teamLeaderId: objectIdSchema.optional().nullable(),
  memberIds: z.array(objectIdSchema).optional(),
  departmentId: objectIdSchema.optional().nullable(),
  startDate: z.coerce.date().optional(),
  endDate: z.coerce.date().optional().nullable(),
  budget: z.number().nonnegative().optional(),
  priority: z.enum(['low', 'medium', 'high', 'critical']).optional(),
  status: z
    .enum(['planning', 'active', 'on_hold', 'completed', 'cancelled'])
    .optional(),
  progress: z.number().min(0).max(100).optional(),
});

export const addProjectAttachmentSchema = z.object({
  name: z.string().trim().min(1).max(120),
  url: z.string().trim().url('Valid attachment URL is required'),
  mimeType: z.string().trim().min(1).default('application/octet-stream'),
  sizeBytes: z.number().int().nonnegative().optional(),
});

export const listProjectsQuerySchema = paginationQuerySchema.extend({
  status: z
    .enum(['planning', 'active', 'on_hold', 'completed', 'cancelled'])
    .optional(),
  priority: z.enum(['low', 'medium', 'high', 'critical']).optional(),
  managerId: objectIdSchema.optional(),
  startDateFrom: z.coerce.date().optional(),
  startDateTo: z.coerce.date().optional(),
  endDateFrom: z.coerce.date().optional(),
  endDateTo: z.coerce.date().optional(),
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
