import { z } from 'zod';
import { objectIdSchema } from './common.validator.js';

export const dashboardFilterQuerySchema = z.object({
  view: z
    .enum(['director', 'hr', 'project_manager', 'team_leader', 'employee'])
    .optional(),
  dateRange: z
    .enum([
      'today',
      'this_week',
      'this_month',
      'prev_month',
      'this_quarter',
      'this_year',
      'custom',
    ])
    .optional()
    .default('this_month'),
  startDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid startDate (YYYY-MM-DD)')
    .optional(),
  endDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid endDate (YYYY-MM-DD)')
    .optional(),
  departmentId: objectIdSchema.optional(),
  projectId: objectIdSchema.optional(),
  managerId: objectIdSchema.optional(),
  teamLeaderId: objectIdSchema.optional(),
  employeeId: objectIdSchema.optional(),
});

export type DashboardFilterQuery = z.infer<typeof dashboardFilterQuerySchema>;
