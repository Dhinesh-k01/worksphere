import { z } from 'zod';
import { NOTIFICATION_TYPES } from '../models/Notification.model.js';
import { objectIdSchema, paginationQuerySchema } from './common.validator.js';

const RECURRENCES = ['none', 'daily', 'weekly', 'monthly'] as const;
const STATUSES = ['pending', 'sent', 'snoozed', 'cancelled'] as const;
const ENTITY_TYPES = ['general', 'task', 'ticket', 'meeting', 'reimbursement', 'timesheet'] as const;
const HH_MM_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

export const listRemindersQuerySchema = paginationQuerySchema.extend({
  status: z.enum(STATUSES).optional(),
});

export const createReminderSchema = z.object({
  title: z.string().trim().min(2, 'Title is required').max(160),
  message: z.string().trim().max(500).optional().default(''),
  remindAt: z.coerce.date(),
  recurrence: z.enum(RECURRENCES).optional().default('none'),
  entityType: z.enum(ENTITY_TYPES).optional().default('general'),
  entityId: objectIdSchema.optional().nullable(),
  actionUrl: z.string().trim().max(250).optional(),
  targetUserId: objectIdSchema.optional(),
});

export const snoozeReminderSchema = z.object({
  minutes: z.number().int().min(5).max(10080),
});

export const updatePreferencesSchema = z.object({
  inAppEnabled: z.boolean().optional(),
  soundEnabled: z.boolean().optional(),
  emailDigestEnabled: z.boolean().optional(),
  mutedTypes: z.array(z.enum(NOTIFICATION_TYPES as [string, ...string[]])).optional(),
  quietHoursStart: z
    .union([z.string().trim().regex(HH_MM_REGEX, 'Use HH:mm format'), z.literal('')])
    .optional(),
  quietHoursEnd: z
    .union([z.string().trim().regex(HH_MM_REGEX, 'Use HH:mm format'), z.literal('')])
    .optional(),
  checkoutReminderEnabled: z.boolean().optional(),
  meetingReminderMinutes: z.number().int().min(0).max(120).optional(),
});
