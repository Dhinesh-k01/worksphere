import { z } from 'zod';
import { objectIdSchema, paginationQuerySchema } from './common.validator.js';

export const listUsersQuerySchema = paginationQuerySchema.extend({
  roleId: objectIdSchema.optional(),
  isActive: z.enum(['true', 'false']).optional(),
});

export const createRoleSchema = z.object({
  name: z.string().trim().min(2, 'Role name must be at least 2 characters').max(60),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(60)
    .regex(/^[a-z0-9_]+$/, 'Slug must contain lowercase letters, numbers, or underscores')
    .optional(),
  description: z.string().trim().max(250).optional().default(''),
  permissionIds: z.array(objectIdSchema).optional().default([]),
  menuKeys: z.array(z.string().trim().min(1)).optional().default(['dashboard']),
});

export const updateRoleSchema = z.object({
  name: z.string().trim().min(2).max(60).optional(),
  description: z.string().trim().max(250).optional(),
  permissionIds: z.array(objectIdSchema).optional(),
  menuKeys: z.array(z.string().trim().min(1)).optional(),
  isActive: z.boolean().optional(),
});

export const updateRolePermissionsSchema = z.object({
  permissionIds: z.array(objectIdSchema),
  menuKeys: z.array(z.string().trim().min(1)).optional(),
});

export const assignUserRolesSchema = z.object({
  roleIds: z
    .array(objectIdSchema)
    .min(1, 'At least one role must be assigned to a user'),
});
