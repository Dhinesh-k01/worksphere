import crypto from 'node:crypto';
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

export const ALLOWED_UPLOAD_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'application/pdf',
  'text/plain',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

export const MAX_UPLOAD_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export class StorageService {
  private client: S3Client | null = null;

  private getS3Client(): S3Client {
    if (!env.awsRegion || !env.awsS3Bucket) {
      throw new ApiError(
        503,
        'AWS S3 is not configured. Set AWS_REGION and AWS_S3_BUCKET.'
      );
    }
    if (!this.client) {
      this.client = new S3Client({ region: env.awsRegion });
    }
    return this.client;
  }

  async createPresignedUploadUrl(input: {
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    folder?: 'employees' | 'projects' | 'tasks' | 'chat';
  }) {
    if (!ALLOWED_UPLOAD_MIME_TYPES.has(input.mimeType)) {
      throw new ApiError(400, `Unsupported file type: ${input.mimeType}`);
    }
    if (input.sizeBytes <= 0 || input.sizeBytes > MAX_UPLOAD_SIZE_BYTES) {
      throw new ApiError(400, 'File size must be between 1 byte and 10 MB');
    }

    const s3 = this.getS3Client();
    const safeName = input.fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
    const folder = input.folder ?? 'employees';
    const key = `${folder}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}-${safeName}`;

    const command = new PutObjectCommand({
      Bucket: env.awsS3Bucket,
      Key: key,
      ContentType: input.mimeType,
    });

    const uploadUrl = await getSignedUrl(s3, command, { expiresIn: 300 });
    const fileUrl = `https://${env.awsS3Bucket}.s3.${env.awsRegion}.amazonaws.com/${key}`;

    return { uploadUrl, fileUrl, key, expiresInSeconds: 300 };
  }
}

export const isStorageConfigured = () => Boolean(env.awsRegion && env.awsS3Bucket);

export const storageService = new StorageService();
