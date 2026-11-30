import { z } from 'zod';
import { objectIdSchema, paginationQuerySchema } from './common.validator.js';

const dateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD');
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Time must be HH:mm (24-hour)');

export const listEodReportsQuerySchema = paginationQuerySchema.extend({
  scope: z.enum(['mine', 'team']).optional(),
  dateFrom: dateKey.optional(),
  dateTo: dateKey.optional(),
  status: z.enum(['queued', 'processing', 'delivered', 'partially_delivered', 'failed']).optional(),
  projectId: objectIdSchema.optional(),
  employeeId: objectIdSchema.optional(),
});

export const updateAttendanceSettingsSchema = z
  .object({
    checkoutReminderEnabled: z.boolean().optional(),
    checkoutReminderTime: hhmm.optional(),
    workingDays: z.array(z.number().int().min(0).max(6)).min(1).max(7).optional(),
    eodRequiredOnCheckout: z.boolean().optional(),
    eodAutoGenerate: z.boolean().optional(),
    eodAutoGenerateTime: hhmm.optional(),
  })
  .strict();
