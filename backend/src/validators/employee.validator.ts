import { z } from 'zod';
import { objectIdSchema, paginationQuerySchema } from './common.validator.js';

const addressSchema = z
  .object({
    street: z.string().trim().optional(),
    city: z.string().trim().optional(),
    state: z.string().trim().optional(),
    country: z.string().trim().optional(),
    postalCode: z.string().trim().optional(),
  })
  .optional();

export const createEmployeeSchema = z
  .object({
    employeeCode: z
      .string()
      .trim()
      .min(2, 'Employee ID is required')
      .max(30)
      .toUpperCase(),
    firstName: z.string().trim().min(2, 'First name is required').max(50),
    lastName: z.string().trim().min(1, 'Last name is required').max(50),
    email: z.string().trim().email('Valid email is required').toLowerCase(),
    countryCode: z.string().trim().default('+91'),
    mobileNumber: z.string().trim().optional(),
    phone: z.string().trim().optional(),
    departmentId: objectIdSchema,
    designation: z.string().trim().min(2, 'Designation is required').max(80),
    joiningDate: z.coerce
      .date()
      .refine((d) => d <= new Date(), 'Joining date cannot be in the future'),
    employmentStatus: z
      .enum(['active', 'inactive', 'on_leave', 'terminated'])
      .optional()
      .default('active'),
    reportingManagerId: objectIdSchema.optional().nullable(),
    profilePhotoUrl: z
      .string()
      .trim()
      .url('Invalid photo URL')
      .optional()
      .or(z.literal('')),
    address: addressSchema,
  })
  .refine((data) => Boolean(data.mobileNumber || data.phone), {
    message: 'Mobile number is required',
    path: ['mobileNumber'],
  });

export const updateEmployeeSchema = z.object({
  firstName: z.string().trim().min(2).max(50).optional(),
  lastName: z.string().trim().min(1).max(50).optional(),
  email: z.string().trim().email('Valid email is required').toLowerCase().optional(),
  countryCode: z.string().trim().optional(),
  mobileNumber: z.string().trim().optional(),
  phone: z.string().trim().optional(),
  departmentId: objectIdSchema.optional(),
  designation: z.string().trim().min(2).max(80).optional(),
  joiningDate: z.coerce
    .date()
    .refine((d) => d <= new Date(), 'Joining date cannot be in the future')
    .optional(),
  employmentStatus: z.enum(['active', 'inactive', 'on_leave', 'terminated']).optional(),
  reportingManagerId: objectIdSchema.optional().nullable(),
  profilePhotoUrl: z.string().trim().url().optional().or(z.literal('')),
  address: addressSchema,
});

export const addEmployeeDocumentSchema = z.object({
  name: z.string().trim().min(1, 'Document name is required').max(120),
  url: z.string().trim().url('Valid document URL is required'),
  mimeType: z.string().trim().min(1).default('application/pdf'),
  sizeBytes: z.number().int().nonnegative().optional(),
});

export const employeeDocParamSchema = z.object({
  id: objectIdSchema,
  docId: objectIdSchema,
});

export const listEmployeesQuerySchema = paginationQuerySchema.extend({
  departmentId: objectIdSchema.optional(),
  designation: z.string().trim().optional(),
  employmentStatus: z.enum(['active', 'inactive', 'on_leave', 'terminated']).optional(),
  reportingManagerId: objectIdSchema.optional(),
  joiningDateFrom: z.string().optional(),
  joiningDateTo: z.string().optional(),
});
