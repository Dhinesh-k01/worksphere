import { z } from 'zod';
import { objectIdSchema, paginationQuerySchema } from './common.validator.js';

const CLIENT_TYPES = [
  'enterprise',
  'mid_market',
  'smb',
  'startup',
  'government',
  'individual',
  'other',
] as const;

const CLIENT_STATUSES = ['active', 'inactive', 'onboarding', 'archived'] as const;
const COMMUNICATION_TYPES = ['note', 'call', 'email', 'meeting'] as const;

const addressSchema = z
  .object({
    line1: z.string().trim().max(200).optional(),
    line2: z.string().trim().max(200).optional(),
    city: z.string().trim().max(100).optional(),
    state: z.string().trim().max(100).optional(),
    country: z.string().trim().max(100).optional(),
    postalCode: z.string().trim().max(20).optional(),
  })
  .optional();

const alternateContactSchema = z
  .object({
    name: z.string().trim().max(120).optional(),
    email: z
      .union([z.string().trim().email('Invalid alternate contact email'), z.literal('')])
      .optional(),
    phoneCountryCode: z.string().trim().max(10).optional(),
    phoneNumber: z.string().trim().max(20).optional(),
  })
  .optional();

const taxInfoSchema = z
  .object({
    gstNumber: z
      .string()
      .trim()
      .max(30)
      .regex(/^[A-Za-z0-9-]*$/, 'GST / Tax number must be alphanumeric')
      .optional(),
    panNumber: z
      .string()
      .trim()
      .max(20)
      .regex(/^[A-Za-z0-9]*$/, 'PAN number must be alphanumeric')
      .optional(),
    taxId: z.string().trim().max(50).optional(),
  })
  .optional();

export const listClientsQuerySchema = paginationQuerySchema.extend({
  status: z.enum(CLIENT_STATUSES).optional(),
  clientType: z.enum(CLIENT_TYPES).optional(),
  industry: z.string().trim().max(100).optional(),
  accountManagerId: objectIdSchema.optional(),
  isActive: z.enum(['true', 'false']).optional(),
});

export const createClientSchema = z.object({
  clientId: z
    .string()
    .trim()
    .min(2)
    .max(30)
    .regex(/^[A-Za-z0-9_-]+$/, 'Client ID must be alphanumeric with - or _')
    .optional(),
  companyName: z.string().trim().min(2, 'Company name is required').max(150),
  clientType: z.enum(CLIENT_TYPES).optional().default('enterprise'),
  primaryContactPerson: z.string().trim().min(2, 'Primary contact person is required').max(120),
  contactEmail: z.string().trim().email('Valid contact email is required'),
  phoneCountryCode: z.string().trim().min(1).max(10).optional().default('+91'),
  phoneNumber: z.string().trim().min(6, 'Phone number is required').max(20),
  alternateContact: alternateContactSchema,
  billingAddress: addressSchema,
  registeredAddress: addressSchema,
  taxInfo: taxInfoSchema,
  website: z
    .union([z.string().trim().url('Website must be a valid URL (include https://)'), z.literal('')])
    .optional(),
  industry: z.string().trim().max(100).optional().default(''),
  accountManagerId: objectIdSchema.nullable().optional(),
  status: z.enum(CLIENT_STATUSES).optional().default('active'),
  notes: z.string().trim().max(3000).optional().default(''),
});

export const updateClientSchema = createClientSchema.partial();

export const updateClientStatusSchema = z.object({
  status: z.enum(CLIENT_STATUSES),
});

export const addClientNoteSchema = z.object({
  type: z.enum(COMMUNICATION_TYPES).optional().default('note'),
  summary: z.string().trim().min(2, 'Summary is required').max(300),
  details: z.string().trim().max(2000).optional().default(''),
});

export const addClientDocumentSchema = z.object({
  name: z.string().trim().min(1, 'Document name is required').max(200),
  url: z.string().trim().min(1, 'Document URL is required').max(1000),
  mimeType: z.string().trim().min(1).max(120).optional().default('application/octet-stream'),
  sizeBytes: z.number().nonnegative().optional(),
});
