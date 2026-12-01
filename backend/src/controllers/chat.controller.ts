import { Request, Response } from 'express';
import { chatService } from '../services/chat.service.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const listConversations = asyncHandler(async (req: Request, res: Response) => {
  const items = await chatService.listConversations(req.user!);
  res.status(200).json(ApiResponse.success(items, 'Conversations fetched'));
});

export const getUnreadChatCount = asyncHandler(async (req: Request, res: Response) => {
  const totalUnread = await chatService.getTotalUnread(req.user!);
  res.status(200).json(ApiResponse.success({ totalUnread }, 'Unread chat count fetched'));
});

export const getProjectConversation = asyncHandler(async (req: Request, res: Response) => {
  const conversation = await chatService.getProjectConversation(
    req.user!,
    req.params.projectId as string
  );
  res.status(200).json(ApiResponse.success(conversation, 'Project conversation fetched'));
});

export const getTaskConversation = asyncHandler(async (req: Request, res: Response) => {
  const conversation = await chatService.getTaskConversation(
    req.user!,
    req.params.taskId as string
  );
  res.status(200).json(ApiResponse.success(conversation, 'Task discussion fetched'));
});

export const listMessages = asyncHandler(async (req: Request, res: Response) => {
  const query = (res.locals.validatedQuery ?? {}) as { before?: string; limit?: number };
  const result = await chatService.listMessages(
    req.user!,
    req.params.conversationId as string,
    query
  );
  res.status(200).json(ApiResponse.success(result, 'Messages fetched'));
});

export const sendMessage = asyncHandler(async (req: Request, res: Response) => {
  const message = await chatService.sendMessage(
    req.user!,
    req.params.conversationId as string,
    req.body
  );
  res.status(201).json(ApiResponse.success(message, 'Message sent'));
});

export const editMessage = asyncHandler(async (req: Request, res: Response) => {
  const message = await chatService.editMessage(
    req.user!,
    req.params.conversationId as string,
    req.params.messageId as string,
    req.body.content
  );
  res.status(200).json(ApiResponse.success(message, 'Message updated'));
});

export const deleteMessage = asyncHandler(async (req: Request, res: Response) => {
  const message = await chatService.deleteMessage(
    req.user!,
    req.params.conversationId as string,
    req.params.messageId as string
  );
  res.status(200).json(ApiResponse.success(message, 'Message deleted'));
});

export const markConversationRead = asyncHandler(async (req: Request, res: Response) => {
  const result = await chatService.markRead(req.user!, req.params.conversationId as string);
  res.status(200).json(ApiResponse.success(result, 'Conversation marked as read'));
});

export const reactToMessage = asyncHandler(async (req: Request, res: Response) => {
  const result = await chatService.toggleReaction(
    req.user!,
    req.params.conversationId as string,
    req.params.messageId as string,
    req.body.emoji
  );
  res.status(200).json(ApiResponse.success(result, 'Message reaction updated'));
});

export const removeMessageReaction = asyncHandler(async (req: Request, res: Response) => {
  const result = await chatService.removeReaction(
    req.user!,
    req.params.conversationId as string,
    req.params.messageId as string
  );
  res.status(200).json(ApiResponse.success(result, 'Message reaction removed'));
});

export const getConversationMembers = asyncHandler(async (req: Request, res: Response) => {
  const result = await chatService.getConversationMembers(
    req.user!,
    req.params.conversationId as string
  );
  res.status(200).json(ApiResponse.success(result, 'Conversation members fetched'));
});

export const leaveConversation = asyncHandler(async (req: Request, res: Response) => {
  const result = await chatService.leaveConversation(
    req.user!,
    req.params.conversationId as string
  );
  res.status(200).json(ApiResponse.success(result, 'You have left the group conversation'));
});

export const readdChatMember = asyncHandler(async (req: Request, res: Response) => {
  const result = await chatService.readdMember(
    req.user!,
    req.params.conversationId as string,
    req.body.userId
  );
  res.status(200).json(ApiResponse.success(result, 'Member added back to the group conversation'));
});
