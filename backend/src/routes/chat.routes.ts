import { Router } from 'express';
import { PERMISSIONS } from '../config/permissions.js';
import {
  deleteMessage,
  editMessage,
  getConversationMembers,
  getProjectConversation,
  getTaskConversation,
  getUnreadChatCount,
  leaveConversation,
  listConversations,
  listMessages,
  markConversationRead,
  reactToMessage,
  readdChatMember,
  removeMessageReaction,
  sendMessage,
} from '../controllers/chat.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { chatRateLimiter } from '../middlewares/rateLimit.middleware.js';
import { requireAnyPermission, requirePermissions } from '../middlewares/rbac.middleware.js';
import { validateRequest } from '../middlewares/validate.middleware.js';
import {
  conversationIdParamSchema,
  editMessageSchema,
  listMessagesQuerySchema,
  messageIdParamSchema,
  projectIdParamSchema,
  reactToMessageSchema,
  readdChatMemberSchema,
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
router.post(
  '/conversations/:conversationId/leave',
  requirePermissions(PERMISSIONS.CHAT_PROJECT),
  validateRequest({ params: conversationIdParamSchema }),
  leaveConversation
);
router.post(
  '/conversations/:conversationId/members/readd',
  requirePermissions(PERMISSIONS.CHAT_PROJECT),
  validateRequest({ params: conversationIdParamSchema, body: readdChatMemberSchema }),
  readdChatMember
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
router.patch(
  '/conversations/:conversationId/messages/:messageId',
  anyChat,
  validateRequest({ params: messageIdParamSchema, body: editMessageSchema }),
  editMessage
);
router.delete(
  '/conversations/:conversationId/messages/:messageId',
  anyChat,
  validateRequest({ params: messageIdParamSchema }),
  deleteMessage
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
