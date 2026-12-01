import { z } from 'zod';
import { objectIdSchema, paginationQuerySchema } from './common.validator.js';

const MEETING_TYPES = [
  'standup',
  'sprint_planning',
  'client_review',
  'one_on_one',
  'all_hands',
  'retrospective',
  'other',
] as const;

const MEETING_STATUSES = [
  'scheduled',
  'in_progress',
  'completed',
  'cancelled',
  'rescheduled',
] as const;

export const listMeetingsQuerySchema = paginationQuerySchema.extend({
  status: z.enum(MEETING_STATUSES).optional(),
  meetingType: z.enum(MEETING_TYPES).optional(),
  projectId: objectIdSchema.optional(),
  clientId: objectIdSchema.optional(),
});

export const createMeetingSchema = z
  .object({
    title: z.string().trim().min(2, 'Meeting title is required').max(150),
    description: z.string().trim().max(2000).optional().default(''),
    meetingType: z.enum(MEETING_TYPES).optional().default('other'),
    projectId: objectIdSchema.optional().nullable(),
    clientId: objectIdSchema.optional().nullable(),
    participantUserIds: z.array(objectIdSchema).optional().default([]),
    externalClientContacts: z
      .array(
        z.object({
          name: z.string().trim().min(1),
          email: z.string().trim().email(),
        })
      )
      .optional()
      .default([]),
    startTime: z.coerce.date(),
    endTime: z.coerce.date(),
    locationOrLink: z.string().trim().max(300).optional().default(''),
    agenda: z.string().trim().max(3000).optional().default(''),
    followUpDate: z.coerce.date().optional().nullable(),
  })
  .refine((d) => d.endTime > d.startTime, {
    message: 'End time must be after start time',
    path: ['endTime'],
  });

export const updateMeetingSchema = z.object({
  title: z.string().trim().min(2).max(150).optional(),
  description: z.string().trim().max(2000).optional(),
  meetingType: z.enum(MEETING_TYPES).optional(),
  startTime: z.coerce.date().optional(),
  endTime: z.coerce.date().optional(),
  locationOrLink: z.string().trim().max(300).optional(),
  agenda: z.string().trim().max(3000).optional(),
  notes: z.string().trim().max(5000).optional(),
  followUpDate: z.coerce.date().optional().nullable(),
  status: z.enum(MEETING_STATUSES).optional(),
  cancellationReason: z.string().trim().max(500).optional(),
  participantUserIds: z.array(objectIdSchema).optional(),
  participantAttendance: z
    .array(
      z.object({
        userId: objectIdSchema,
        attendanceStatus: z.enum(['invited', 'accepted', 'attended', 'absent', 'declined']),
      })
    )
    .optional(),
});

export const addActionItemSchema = z.object({
  title: z.string().trim().min(2, 'Action item title is required').max(200),
  assigneeEmployeeId: objectIdSchema.optional().nullable(),
  dueDate: z.coerce.date().optional().nullable(),
});

export const updateActionItemSchema = z.object({
  title: z.string().trim().min(2, 'Action item title is required').max(200).optional(),
  status: z.enum(['pending', 'in_progress', 'completed']).optional(),
});

export const listEventsQuerySchema = paginationQuerySchema.extend({
  eventType: z.string().trim().optional(),
  employeeId: objectIdSchema.optional(),
  projectId: objectIdSchema.optional(),
  departmentId: objectIdSchema.optional(),
  dateFrom: z.coerce.date().optional(),
  dateTo: z.coerce.date().optional(),
});
