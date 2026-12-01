import { z } from 'zod';

export const reportFilterQuerySchema = z
  .object({
    year: z.coerce.number().int().min(2000).max(2100).optional(),
    month: z.coerce.number().int().min(1).max(12).optional(),
    startDate: z.string().optional(),
    endDate: z.string().optional(),
  })
  .refine(
    (q) => !q.startDate || !q.endDate || q.startDate <= q.endDate,
    { message: 'startDate cannot be later than endDate', path: ['endDate'] }
  );

export const exportReportQuerySchema = reportFilterQuerySchema.and(
  z.object({
    type: z.enum([
      'employees',
      'attendance',
      'leave',
      'projects',
      'tasks',
      'departments',
      'time_entries',
      'tickets',
      'reimbursements',
    ]),
  })
);
