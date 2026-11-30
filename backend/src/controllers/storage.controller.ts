import { Request, Response } from 'express';
import { z } from 'zod';
import { storageService } from '../services/storage.service.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const presignUploadSchema = z.object({
  fileName: z.string().trim().min(1).max(160),
  mimeType: z.string().trim().min(3).max(120),
  sizeBytes: z.number().int().positive(),
  folder: z.enum(['employees', 'projects', 'tasks']).optional(),
});

export const presignUpload = asyncHandler(async (req: Request, res: Response) => {
  const result = await storageService.createPresignedUploadUrl(req.body);
  res.status(200).json(ApiResponse.success(result, 'Pre-signed S3 upload URL generated'));
});
