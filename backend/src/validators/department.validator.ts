import { z } from 'zod';
import { objectIdSchema, paginationQuerySchema } from './common.validator.js';

export const createDepartmentSchema = z.object({
  name: z.string().trim().min(2, 'Department name is required').max(80),
  code: z
    .string()
    .trim()
    .min(2, 'Department code is required')
    .max(20)
    .toUpperCase(),
  description: z.string().trim().max(300).optional().default(''),
  managerId: objectIdSchema.optional().nullable(),
});

export const updateDepartmentSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  code: z.string().trim().min(2).max(20).toUpperCase().optional(),
  description: z.string().trim().max(300).optional(),
  managerId: objectIdSchema.optional().nullable(),
  isActive: z.boolean().optional(),
});

export const listDepartmentsQuerySchema = paginationQuerySchema.extend({
  isActive: z.enum(['true', 'false']).optional(),
});
