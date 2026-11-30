import { z } from 'zod';
import { objectIdSchema } from './common.validator.js';

export const bulkImportEmployeesSchema = z.object({
  idempotencyKey: z.string().trim().min(4).max(80).optional(),
  rows: z
    .array(
      z.object({
        employeeCode: z.string().trim().min(2).max(30).toUpperCase(),
        firstName: z.string().trim().min(2).max(50),
        lastName: z.string().trim().min(1).max(50),
        email: z.string().trim().email().toLowerCase(),
        phone: z.string().trim().min(6).max(25),
        departmentId: objectIdSchema,
        designation: z.string().trim().min(2).max(80),
        joiningDate: z.string().min(4),
      })
    )
    .min(1)
    .max(500),
});

export const enqueueReportSchema = z.object({
  type: z.enum([
    'employees',
    'attendance',
    'leave',
    'projects',
    'tasks',
    'departments',
  ]),
  year: z.number().int().min(2000).max(2100).optional(),
  month: z.number().int().min(1).max(12).optional(),
});
