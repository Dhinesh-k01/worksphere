import { z } from 'zod';
import { objectIdSchema } from './common.validator.js';

export const createLeavePolicySchema = z.object({
  name: z.string().trim().min(2).max(80),
  code: z.string().trim().min(1).max(20).toUpperCase(),
  description: z.string().trim().max(500).optional().default(''),
  defaultDaysPerYear: z.number().min(0).max(366),
  monthlyAllocation: z.number().min(0).max(100).optional(),
  accrualMethod: z.enum(['annual', 'monthly', 'quarterly', 'manual']).default('annual'),
  maxAccumulation: z.number().min(0).max(500).optional().default(0),
  carryForwardEnabled: z.boolean().optional().default(false),
  carryForwardLimit: z.number().min(0).max(366).optional().default(0),
  minDuration: z.number().min(0).max(30).optional().default(0.5),
  maxConsecutiveDays: z.number().min(0).max(366).optional().default(0),
  halfDayAllowed: z.boolean().optional().default(true),
  isPaid: z.boolean().optional().default(true),
  unit: z.enum(['days', 'hours']).optional().default('days'),
  allowNegativeBalance: z.boolean().optional().default(false),
  applicableCategories: z.array(z.string().trim().min(1)).optional().default(['all']),
  effectiveStartDate: z.coerce.date().optional(),
  effectiveEndDate: z.coerce.date().optional(),
  isActive: z.boolean().optional().default(true),
  reason: z.string().trim().max(500).optional(),
});

export const updateLeavePolicySchema = createLeavePolicySchema.partial();

export const previewLeaveAllocationSchema = z.object({
  name: z.string().trim().min(1),
  defaultDaysPerYear: z.number().min(0),
  monthlyAllocation: z.number().min(0).optional(),
  accrualMethod: z.enum(['annual', 'monthly', 'quarterly', 'manual']),
  unit: z.enum(['days', 'hours']).default('days'),
  maxAccumulation: z.number().min(0).optional(),
});

export const runAccrualSchema = z.object({
  year: z.coerce.number().int().min(2020).max(2100),
  month: z.coerce.number().int().min(1).max(12),
  leaveTypeId: objectIdSchema.optional(),
  dryRun: z.boolean().optional().default(false),
  reason: z.string().trim().max(500).optional(),
});

export const createHolidaySchema = z.object({
  name: z.string().trim().min(2).max(120),
  dateKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format'),
  type: z.enum(['public', 'national', 'festival', 'company', 'optional', 'regional']).default('company'),
  description: z.string().trim().max(500).optional().default(''),
  applicableDepartments: z.array(objectIdSchema).optional().default([]),
  isPaid: z.boolean().optional().default(true),
  isOptional: z.boolean().optional(),
  status: z.enum(['active', 'inactive']).optional().default('active'),
});

export const updateHolidaySchema = createHolidaySchema.partial();

export const importHolidaysSchema = z.object({
  items: z.array(
    z.object({
      name: z.string().trim().min(2).max(120),
      dateKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      type: z.enum(['public', 'national', 'festival', 'company', 'optional', 'regional']).optional(),
      description: z.string().trim().max(500).optional(),
      isPaid: z.boolean().optional(),
      isOptional: z.boolean().optional(),
    })
  ).min(1).max(200),
});

export const updateWorkingDaysSchema = z.object({
  days: z.array(
    z.object({
      weekday: z.number().int().min(0).max(6),
      status: z.enum(['working', 'half_day', 'weekly_off']),
      workingHours: z.number().min(0).max(24),
    })
  ).length(7),
  reason: z.string().trim().max(500).optional(),
});

export const updateLeaveYearSchema = z.object({
  currentYear: z.number().int().min(2020).max(2100).optional(),
  startMonth: z.number().int().min(1).max(12).optional(),
  startDay: z.number().int().min(1).max(31).optional(),
  accrualDayOfMonth: z.number().int().min(1).max(28).optional(),
  prorationForNewJoiners: z.boolean().optional(),
  deductLeaveOnHoliday: z.boolean().optional(),
  reason: z.string().trim().max(500).optional(),
});

export const updateAttendancePolicySchema = z.object({
  officialCheckInTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  officialCheckOutTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  gracePeriodMinutes: z.number().int().min(0).max(120).optional(),
  halfDayThresholdMinutes: z.number().int().min(60).max(480).optional(),
  minWorkingHours: z.number().min(1).max(16).optional(),
  overtimeThresholdMinutes: z.number().int().min(240).max(960).optional(),
  breakDurationMinutes: z.number().int().min(0).max(180).optional(),
  checkoutReminderEnabled: z.boolean().optional(),
  checkoutReminderTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  eodRequiredOnCheckout: z.boolean().optional(),
  eodAutoGenerate: z.boolean().optional(),
  eodAutoGenerateTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  timezone: z.string().trim().min(3).max(64).optional(),
  weekendAttendancePolicy: z.enum(['off', 'optional', 'overtime']).optional(),
  holidayAttendancePolicy: z.enum(['off', 'optional', 'overtime']).optional(),
});

export const attendanceMasterQuerySchema = z.object({
  year: z.coerce.number().int().min(2020).max(2100).default(new Date().getUTCFullYear()),
  month: z.coerce.number().int().min(1).max(12).default(new Date().getUTCMonth() + 1),
  search: z.string().trim().max(100).optional(),
  employeeCode: z.string().trim().max(50).optional(),
  departmentId: objectIdSchema.optional(),
  designation: z.string().trim().max(100).optional(),
  status: z.string().trim().max(40).optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});
