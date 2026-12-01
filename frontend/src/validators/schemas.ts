import { z } from 'zod';

export const phoneRegex = /^\+?[0-9\s\-()]{7,20}$/;

export const employeeFormSchema = z
  .object({
    employeeCode: z
      .string()
      .trim()
      .min(2, 'Employee ID must be at least 2 characters')
      .max(30, 'Employee ID must be at most 30 characters'),
    firstName: z
      .string()
      .trim()
      .min(2, 'First name must be at least 2 characters')
      .max(50, 'First name must be at most 50 characters'),
    lastName: z
      .string()
      .trim()
      .max(50, 'Last name must be at most 50 characters'),
    email: z.string().trim().email('Please enter a valid work email address'),
    countryCode: z.string().trim().min(2, 'Select a country code'),
    mobileNumber: z
      .string()
      .trim()
      .regex(/^\d+$/, 'Mobile number must contain only digits'),
    departmentId: z.string().min(1, 'Please select a department'),
    designation: z
      .string()
      .trim()
      .min(2, 'Designation must be at least 2 characters')
      .max(80),
    joiningDate: z
      .string()
      .min(1, 'Joining date is required')
      .refine((val) => val <= new Date().toISOString().slice(0, 10), {
        message: 'Joining date cannot be in the future',
      }),
    employmentStatus: z.enum(['active', 'inactive', 'on_leave', 'terminated']),
    reportingManagerId: z.string().optional(),
    profilePhotoUrl: z
      .string()
      .trim()
      .url('Please enter a valid URL')
      .optional()
      .or(z.literal('')),
  })
  .superRefine((data, ctx) => {
    if (data.countryCode === '+91') {
      if (data.mobileNumber.length !== 10) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['mobileNumber'],
          message: 'Indian mobile number must be exactly 10 digits',
        });
      } else if (!/^[6-9]\d{9}$/.test(data.mobileNumber)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['mobileNumber'],
          message: 'Indian mobile number must start with 6, 7, 8, or 9',
        });
      }
    } else if (data.mobileNumber.length < 6 || data.mobileNumber.length > 15) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['mobileNumber'],
        message: 'Mobile number must be between 6 and 15 digits',
      });
    }
  });

export const departmentFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Department name must be at least 2 characters')
    .max(80),
  code: z
    .string()
    .trim()
    .min(2, 'Department code must be at least 2 characters')
    .max(20)
    .regex(/^[A-Za-z0-9_-]+$/, 'Code can only contain letters, numbers, - or _'),
  description: z.string().trim().max(300, 'Max 300 characters').optional(),
  managerId: z.string().optional(),
});

export const projectFormSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Project name must be at least 2 characters')
      .max(120),
    code: z
      .string()
      .trim()
      .min(2, 'Project code must be at least 2 characters')
      .max(30),
    description: z.string().trim().max(2000).optional(),
    clientId: z.string().optional(),
    managerId: z.string().min(1, 'Please select a project manager'),
    teamLeaderId: z.string().optional(),
    memberIds: z.array(z.string()).default([]),
    startDate: z.string().min(1, 'Start date is required'),
    endDate: z.string().optional(),
    budget: z
      .union([z.coerce.number().min(0, 'Budget must be 0 or greater'), z.nan()])
      .optional(),
    estimatedHours: z
      .union([z.coerce.number().min(0, 'Estimated hours must be 0 or greater'), z.nan()])
      .optional(),
    technologyCategory: z.string().trim().max(100).optional(),
    repositoryUrl: z
      .union([z.string().trim().url('Include https:// in repository URL'), z.literal('')])
      .optional(),
    excludeCancelledInProgress: z.boolean().default(true),
    autoCompleteOn100: z.boolean().default(false),
    priority: z.enum(['low', 'medium', 'high', 'critical']),
    status: z.enum(['planning', 'not_started', 'active', 'on_hold', 'completed', 'cancelled']),
    progress: z.number().min(0).max(100),
  })
  .refine((data) => !data.endDate || data.endDate >= data.startDate, {
    message: 'End date cannot be earlier than start date',
    path: ['endDate'],
  });

export const taskFormSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, 'Task title must be at least 2 characters')
    .max(160),
  description: z.string().trim().max(2000).optional(),
  projectId: z.string().min(1, 'Please select a project'),
  reporterId: z.string().optional(),
  assigneeIds: z.array(z.string()).optional(),
  priority: z.enum(['low', 'medium', 'high', 'urgent']),
  status: z.enum(['todo', 'in_progress', 'in_review', 'completed']),
  dueDate: z.string().optional(),
});

export const leaveRequestFormSchema = z
  .object({
    leaveTypeId: z.string().min(1, 'Please select a leave type'),
    startDate: z
      .string()
      .min(1, 'Start date is required')
      .refine((val) => val >= new Date().toISOString().slice(0, 10), {
        message: 'Start date cannot be in the past',
      }),
    endDate: z.string().min(1, 'End date is required'),
    /** Only used for hour-based leave types such as Permission. */
    startTime: z.string().optional(),
    endTime: z.string().optional(),
    reason: z
      .string()
      .trim()
      .min(5, 'Please provide a reason (at least 5 characters)')
      .max(1000),
  })
  .refine((data) => !data.startTime || !data.endTime || data.endTime > data.startTime, {
    message: 'End time must be after start time',
    path: ['endTime'],
  })
  .refine((data) => data.endDate >= data.startDate, {
    message: 'End date cannot be earlier than start date',
    path: ['endDate'],
  });

export const profileFormSchema = z.object({
  firstName: z.string().trim().min(2, 'First name must be at least 2 characters').max(50),
  lastName: z.string().trim().max(50),
});

export const changePasswordFormSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: z
      .string()
      .min(8, 'New password must be at least 8 characters')
      .regex(/[A-Z]/, 'Must contain at least one uppercase letter')
      .regex(/[a-z]/, 'Must contain at least one lowercase letter')
      .regex(/[0-9]/, 'Must contain at least one number'),
    confirmPassword: z.string().min(1, 'Please confirm your new password'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });
