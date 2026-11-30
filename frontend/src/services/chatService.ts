import axios from 'axios';
import { apiClient } from './api';
import { ApiEnvelope } from './healthService';

export type ConversationType = 'project' | 'task';
export type MessageType = 'text' | 'image' | 'file';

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

export interface ChatMessage {
  _id: string;
  conversationId: string;
  senderId: ChatSender;
  messageType: MessageType;
  content: string;
  attachmentMetadata?: {
    fileName: string;
    fileUrl: string;
    mimeType: string;
    sizeBytes: number;
  };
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
      attachment?: ChatMessage['attachmentMetadata'] & { storageKey?: string };
    }
  ): Promise<ChatMessage> {
    const res = await apiClient.post<ApiEnvelope<ChatMessage>>(
      `/chat/conversations/${conversationId}/messages`,
      payload
    );
    return res.data.data;
  },

  async markRead(conversationId: string): Promise<{ totalUnread: number }> {
    const res = await apiClient.post<ApiEnvelope<{ totalUnread: number }>>(
      `/chat/conversations/${conversationId}/read`
    );
    return res.data.data;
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
