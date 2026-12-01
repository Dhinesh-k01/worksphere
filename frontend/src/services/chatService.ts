import axios from 'axios';
import { apiClient } from './api';
import { ApiEnvelope } from './healthService';

export type ConversationType = 'project' | 'task';
export type MessageType = 'text' | 'image' | 'file' | 'system';

export const SUPPORTED_REACTION_EMOJIS = [
  '👍',
  '❤️',
  '😂',
  '😮',
  '😢',
  '🙏',
  '👏',
  '🔥',
  '🎉',
] as const;

export type ReactionEmoji = (typeof SUPPORTED_REACTION_EMOJIS)[number];

export interface ReactionUserSummary {
  userId: string;
  name: string;
  initials: string;
  profilePhotoUrl?: string;
  designation?: string;
  department?: string;
}

export interface ReactionSummary {
  emoji: ReactionEmoji;
  count: number;
  userIds: string[];
  users: ReactionUserSummary[];
}

export interface ConversationItem {
  _id: string;
  conversationType: ConversationType;
  title: string;
  projectId: string;
  taskId?: string;
  project: { _id: string; name: string; code: string } | null;
  task: { _id: string; title: string; status: string } | null;
  lastMessage?: {
    senderName: string;
    preview: string;
    messageType: MessageType;
    createdAt: string;
  };
  lastMessageAt?: string;
  unreadCount: number;
}

export interface ChatSender {
  _id: string;
  firstName: string;
  lastName: string;
  employeeId?: { _id: string; profilePhotoUrl?: string; designation?: string } | null;
}

export interface ChatReplySummary {
  _id: string;
  content: string;
  messageType: MessageType;
  isDeleted?: boolean;
  senderId?: {
    _id: string;
    firstName: string;
    lastName: string;
  } | null;
}

export interface ChatMessage {
  _id: string;
  conversationId: string;
  senderId: ChatSender;
  messageType: MessageType;
  content: string;
  replyToMessageId?: ChatReplySummary | null;
  editedAt?: string;
  isDeleted?: boolean;
  deletedAt?: string;
  attachmentMetadata?: {
    fileName: string;
    fileUrl: string;
    mimeType: string;
    sizeBytes: number;
  };
  reactions?: ReactionSummary[];
  createdAt: string;
}

export interface ReadState {
  _id: string;
  userId: { _id: string; firstName: string; lastName: string } | null;
  lastReadAt?: string;
}

export interface MessagePage {
  items: ChatMessage[];
  hasMore: boolean;
  nextCursor: string | null;
  readStates: ReadState[];
}

export interface ConversationMemberInfo {
  employeeId: string;
  userId?: string;
  name: string;
  initials: string;
  employeeCode: string;
  profilePhotoUrl?: string;
  designation?: string;
  department?: string;
  role: string;
  isOnline: boolean;
  isProjectManager?: boolean;
  isTeamLeader?: boolean;
  isTaskAssigner?: boolean;
  isAssignee?: boolean;
  isCollaborator?: boolean;
  isTaskManager?: boolean;
}

export interface ConversationMembersResponse {
  conversationId: string;
  conversationType: ConversationType;
  project: {
    _id: string;
    name: string;
    code: string;
    description?: string;
    status: string;
  } | null;
  task: {
    _id: string;
    title: string;
    status: string;
    priority: string;
    assignerName?: string | null;
    assigneeName?: string | null;
  } | null;
  totalMembers: number;
  currentUserRole: string;
  canManageMembers: boolean;
  canLeaveGroup?: boolean;
  members: ConversationMemberInfo[];
  formerMembers?: Array<
    ConversationMemberInfo & { membershipStatus: string; leftAt?: string }
  >;
}

export const CHAT_ALLOWED_MIME = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'application/pdf',
  'text/plain',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
];
export const CHAT_MAX_FILE_BYTES = 10 * 1024 * 1024;

export const chatService = {
  async listConversations(): Promise<ConversationItem[]> {
    const res = await apiClient.get<ApiEnvelope<ConversationItem[]>>('/chat/conversations');
    return res.data.data;
  },

  async getUnreadCount(): Promise<number> {
    const res = await apiClient.get<ApiEnvelope<{ totalUnread: number }>>('/chat/unread-count');
    return res.data.data.totalUnread;
  },

  async getProjectConversation(projectId: string): Promise<ConversationItem> {
    const res = await apiClient.get<ApiEnvelope<ConversationItem>>(
      `/chat/projects/${projectId}/conversation`
    );
    return res.data.data;
  },

  async getTaskConversation(taskId: string): Promise<ConversationItem> {
    const res = await apiClient.get<ApiEnvelope<ConversationItem>>(
      `/chat/tasks/${taskId}/conversation`
    );
    return res.data.data;
  },

  async listMessages(
    conversationId: string,
    params: { before?: string; limit?: number } = {}
  ): Promise<MessagePage> {
    const res = await apiClient.get<ApiEnvelope<MessagePage>>(
      `/chat/conversations/${conversationId}/messages`,
      { params }
    );
    return res.data.data;
  },

  async sendMessage(
    conversationId: string,
    payload: {
      messageType: MessageType;
      content?: string;
      replyToMessageId?: string;
      attachment?: ChatMessage['attachmentMetadata'] & { storageKey?: string };
    }
  ): Promise<ChatMessage> {
    const res = await apiClient.post<ApiEnvelope<ChatMessage>>(
      `/chat/conversations/${conversationId}/messages`,
      payload
    );
    return res.data.data;
  },

  async editMessage(
    conversationId: string,
    messageId: string,
    content: string
  ): Promise<ChatMessage> {
    const res = await apiClient.patch<ApiEnvelope<ChatMessage>>(
      `/chat/conversations/${conversationId}/messages/${messageId}`,
      { content }
    );
    return res.data.data;
  },

  async deleteMessage(
    conversationId: string,
    messageId: string
  ): Promise<ChatMessage> {
    const res = await apiClient.delete<ApiEnvelope<ChatMessage>>(
      `/chat/conversations/${conversationId}/messages/${messageId}`
    );
    return res.data.data;
  },

  async markRead(conversationId: string): Promise<{ totalUnread: number }> {
    const res = await apiClient.post<ApiEnvelope<{ totalUnread: number }>>(
      `/chat/conversations/${conversationId}/read`
    );
    return res.data.data;
  },

  async toggleReaction(
    conversationId: string,
    messageId: string,
    emoji: ReactionEmoji
  ): Promise<{
    conversationId: string;
    messageId: string;
    reactions: ReactionSummary[];
    action: 'added' | 'updated' | 'removed';
  }> {
    const res = await apiClient.post<
      ApiEnvelope<{
        conversationId: string;
        messageId: string;
        reactions: ReactionSummary[];
        action: 'added' | 'updated' | 'removed';
      }>
    >(`/chat/conversations/${conversationId}/messages/${messageId}/reactions`, { emoji });
    return res.data.data;
  },

  async removeReaction(
    conversationId: string,
    messageId: string
  ): Promise<{
    conversationId: string;
    messageId: string;
    reactions: ReactionSummary[];
    action: 'removed';
  }> {
    const res = await apiClient.delete<
      ApiEnvelope<{
        conversationId: string;
        messageId: string;
        reactions: ReactionSummary[];
        action: 'removed';
      }>
    >(`/chat/conversations/${conversationId}/messages/${messageId}/reactions`);
    return res.data.data;
  },

  async getConversationMembers(conversationId: string): Promise<ConversationMembersResponse> {
    const res = await apiClient.get<ApiEnvelope<ConversationMembersResponse>>(
      `/chat/conversations/${conversationId}/members`
    );
    return res.data.data;
  },

  async leaveConversation(conversationId: string): Promise<{ conversationId: string; leftAt: string }> {
    const res = await apiClient.post<ApiEnvelope<{ conversationId: string; leftAt: string }>>(
      `/chat/conversations/${conversationId}/leave`
    );
    return res.data.data;
  },

  async readdChatMember(conversationId: string, userId: string): Promise<void> {
    await apiClient.post(`/chat/conversations/${conversationId}/members/readd`, { userId });
  },

  async isStorageConfigured(): Promise<boolean> {
    const res = await apiClient.get<ApiEnvelope<{ configured: boolean }>>('/storage/status');
    return res.data.data.configured;
  },

  /** Uploads a file directly to S3 through a pre-signed URL issued by the backend. */
  async uploadAttachment(file: File) {
    const presign = await apiClient.post<
      ApiEnvelope<{ uploadUrl: string; fileUrl: string; key: string }>
    >('/storage/presign-upload', {
      fileName: file.name,
      mimeType: file.type,
      sizeBytes: file.size,
      folder: 'chat',
    });
    const { uploadUrl, fileUrl, key } = presign.data.data;
    await axios.put(uploadUrl, file, { headers: { 'Content-Type': file.type } });
    return { fileName: file.name, fileUrl, storageKey: key, mimeType: file.type, sizeBytes: file.size };
  },
};
