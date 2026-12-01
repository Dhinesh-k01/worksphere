import { z } from 'zod';
import { SUPPORTED_REACTION_EMOJIS } from '../models/Chat.model.js';
import { objectIdSchema } from './common.validator.js';

export const conversationIdParamSchema = z.object({ conversationId: objectIdSchema });
export const messageIdParamSchema = z.object({
  conversationId: objectIdSchema,
  messageId: objectIdSchema,
});
export const projectIdParamSchema = z.object({ projectId: objectIdSchema });
export const taskIdParamSchema = z.object({ taskId: objectIdSchema });

export const reactToMessageSchema = z.object({
  emoji: z.enum(SUPPORTED_REACTION_EMOJIS),
});

export const readdChatMemberSchema = z.object({
  userId: objectIdSchema,
});

export const listMessagesQuerySchema = z.object({
  before: objectIdSchema.optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
});

/**
 * There is intentionally no senderId field: the sender is always the
 * authenticated user. Unknown keys are stripped by Zod.
 */
export const sendMessageSchema = z.object({
  messageType: z.enum(['text', 'image', 'file']).default('text'),
  content: z.string().trim().max(4000, 'Message must be at most 4000 characters').optional(),
  replyToMessageId: objectIdSchema.optional(),
  attachment: z
    .object({
      fileName: z.string().trim().min(1).max(160),
      fileUrl: z.string().trim().url().max(1000),
      storageKey: z.string().trim().max(500).optional(),
      mimeType: z.string().trim().min(3).max(120),
      sizeBytes: z.number().int().positive(),
    })
    .optional(),
});

export const editMessageSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, 'Message content cannot be empty')
    .max(4000, 'Message must be at most 4000 characters'),
});
