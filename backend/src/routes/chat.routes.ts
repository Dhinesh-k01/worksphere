import { Router } from 'express';
import { PERMISSIONS } from '../config/permissions.js';
import {
  getConversationMembers,
  getProjectConversation,
  getTaskConversation,
  getUnreadChatCount,
  listConversations,
  listMessages,
  markConversationRead,
  reactToMessage,
  removeMessageReaction,
  sendMessage,
} from '../controllers/chat.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { chatRateLimiter } from '../middlewares/rateLimit.middleware.js';
import { requireAnyPermission, requirePermissions } from '../middlewares/rbac.middleware.js';
import { validateRequest } from '../middlewares/validate.middleware.js';
import {
  conversationIdParamSchema,
  listMessagesQuerySchema,
  messageIdParamSchema,
  projectIdParamSchema,
  reactToMessageSchema,
  sendMessageSchema,
  taskIdParamSchema,
} from '../validators/chat.validator.js';

const router = Router();

router.use(authenticate);
// Fine-grained (project vs task) checks happen in the service per conversation.
const anyChat = requireAnyPermission(PERMISSIONS.CHAT_PROJECT, PERMISSIONS.CHAT_TASK);

router.get('/conversations', anyChat, listConversations);
router.get('/unread-count', anyChat, getUnreadChatCount);
router.get(
  '/projects/:projectId/conversation',
  requirePermissions(PERMISSIONS.CHAT_PROJECT),
  validateRequest({ params: projectIdParamSchema }),
  getProjectConversation
);
router.get(
  '/tasks/:taskId/conversation',
  requirePermissions(PERMISSIONS.CHAT_TASK),
  validateRequest({ params: taskIdParamSchema }),
  getTaskConversation
);
router.get(
  '/conversations/:conversationId/members',
  anyChat,
  validateRequest({ params: conversationIdParamSchema }),
  getConversationMembers
);
router.get(
  '/conversations/:conversationId/messages',
  anyChat,
  validateRequest({ params: conversationIdParamSchema, query: listMessagesQuerySchema }),
  listMessages
);
router.post(
  '/conversations/:conversationId/messages',
  anyChat,
  chatRateLimiter,
  validateRequest({ params: conversationIdParamSchema, body: sendMessageSchema }),
  sendMessage
);
router.post(
  '/conversations/:conversationId/read',
  anyChat,
  validateRequest({ params: conversationIdParamSchema }),
  markConversationRead
);
router.post(
  '/conversations/:conversationId/messages/:messageId/reactions',
  anyChat,
  chatRateLimiter,
  validateRequest({ params: messageIdParamSchema, body: reactToMessageSchema }),
  reactToMessage
);
router.delete(
  '/conversations/:conversationId/messages/:messageId/reactions',
  anyChat,
  validateRequest({ params: messageIdParamSchema }),
  removeMessageReaction
);

export default router;
