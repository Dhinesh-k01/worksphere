import { z } from 'zod';
import { objectIdSchema } from './common.validator.js';

export const passwordStrengthSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must not exceed 128 characters')
  .refine((p) => /[A-Z]/.test(p), 'Password must include an uppercase letter')
  .refine((p) => /[a-z]/.test(p), 'Password must include a lowercase letter')
  .refine((p) => /\d/.test(p), 'Password must include a number');

export const createEmployeeInviteSchema = z.object({
  employeeId: objectIdSchema,
  roleId: objectIdSchema.optional(),
  expiryHours: z.coerce.number().int().min(24).max(72).optional().default(48),
});

export const createClientInviteSchema = z.object({
  clientId: objectIdSchema,
  email: z.string().trim().email('Valid email required'),
  firstName: z.string().trim().min(1, 'First name is required').max(80),
  lastName: z.string().trim().max(80).optional().default(''),
  roleSlug: z.enum(['client']).optional().default('client'),
  expiryHours: z.coerce.number().int().min(24).max(72).optional().default(48),
});

export const resendInviteSchema = z.object({
  expiryHours: z.coerce.number().int().min(24).max(72).optional().default(48),
});

export const revokeInviteSchema = z.object({
  reason: z.string().trim().max(300).optional(),
});

export const validateInviteQuerySchema = z.object({
  token: z.string().trim().min(16, 'Invalid invitation token'),
});

export const acceptInviteSchema = z.object({
  token: z.string().trim().min(16, 'Invalid invitation token'),
  password: passwordStrengthSchema,
});
