import { z } from 'zod';
import { objectIdSchema, paginationQuerySchema } from './common.validator.js';

export const createFolderSchema = z.object({
  projectId: objectIdSchema,
  name: z.string().trim().min(1, 'Folder name is required').max(100),
  parentFolderId: objectIdSchema.optional().nullable(),
});

export const listDocumentsQuerySchema = paginationQuerySchema.extend({
  projectId: objectIdSchema,
  folderId: objectIdSchema.optional(),
  mimeType: z.string().trim().optional(),
  includeArchived: z.enum(['true', 'false']).optional(),
});

export const createDocumentSchema = z.object({
  projectId: objectIdSchema,
  folderId: objectIdSchema.optional().nullable(),
  name: z.string().trim().min(1, 'Document name is required').max(200),
  description: z.string().trim().max(1000).optional().default(''),
  fileUrl: z.string().trim().url('Valid file URL is required'),
  s3Key: z.string().trim().max(500).optional(),
  mimeType: z.string().trim().min(1).max(150).default('application/pdf'),
  sizeBytes: z.number().int().nonnegative().optional(),
  clientVisible: z.boolean().optional().default(false),
});

export const addDocumentVersionSchema = z.object({
  fileUrl: z.string().trim().url('Valid file URL is required'),
  s3Key: z.string().trim().max(500).optional(),
  mimeType: z.string().trim().min(1).max(150).default('application/pdf'),
  sizeBytes: z.number().int().nonnegative().optional(),
  note: z.string().trim().max(500).optional().default(''),
});

export const updateDocumentSchema = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  description: z.string().trim().max(1000).optional(),
  folderId: objectIdSchema.optional().nullable(),
  clientVisible: z.boolean().optional(),
  isArchived: z.boolean().optional(),
});
