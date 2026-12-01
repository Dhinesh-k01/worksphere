import { Document, Schema, Types, model } from 'mongoose';

/**
 * Chat collections.
 *
 * Membership of a conversation is NOT stored as an authoritative list: it is
 * derived on every access from the project (manager, team leader, members) or
 * task (assignee, reporter, project manager, team leader). That way removing
 * someone from a project immediately revokes their chat access.
 * `conversation_members` only tracks per-user read state (for unread counts
 * and read receipts).
 */

export type ConversationType = 'project' | 'task';
export type MessageType = 'text' | 'image' | 'file' | 'system';
export type ConversationMembershipStatus = 'active' | 'left' | 'removed';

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

export interface IConversation extends Document {
  conversationType: ConversationType;
  projectId: Types.ObjectId;
  taskId?: Types.ObjectId;
  title: string;
  lastMessage?: {
    messageId: Types.ObjectId;
    senderUserId: Types.ObjectId;
    senderName: string;
    preview: string;
    messageType: MessageType;
    createdAt: Date;
  };
  lastMessageAt?: Date;
  messageCount: number;
  createdAt: Date;
  updatedAt: Date;
}

const conversationSchema = new Schema<IConversation>(
  {
    conversationType: { type: String, enum: ['project', 'task'], required: true },
    projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true },
    taskId: { type: Schema.Types.ObjectId, ref: 'Task' },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    lastMessage: {
      messageId: { type: Schema.Types.ObjectId, ref: 'Message' },
      senderUserId: { type: Schema.Types.ObjectId, ref: 'User' },
      senderName: { type: String },
      preview: { type: String, maxlength: 160 },
      messageType: { type: String, enum: ['text', 'image', 'file', 'system'] },
      createdAt: { type: Date },
    },
    lastMessageAt: { type: Date },
    messageCount: { type: Number, default: 0 },
  },
  { timestamps: true, collection: 'conversations' }
);

conversationSchema.index(
  { conversationType: 1, projectId: 1 },
  { unique: true, partialFilterExpression: { conversationType: 'project' } }
);
conversationSchema.index(
  { conversationType: 1, taskId: 1 },
  { unique: true, partialFilterExpression: { conversationType: 'task' } }
);
conversationSchema.index({ projectId: 1, lastMessageAt: -1 });

export const Conversation = model<IConversation>('Conversation', conversationSchema);

export interface IConversationMember extends Document {
  conversationId: Types.ObjectId;
  userId: Types.ObjectId;
  membershipStatus: ConversationMembershipStatus;
  joinedAt: Date;
  leftAt?: Date;
  addedBy?: Types.ObjectId;
  removedBy?: Types.ObjectId;
  lastReadAt?: Date;
  lastReadMessageId?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const conversationMemberSchema = new Schema<IConversationMember>(
  {
    conversationId: { type: Schema.Types.ObjectId, ref: 'Conversation', required: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    membershipStatus: {
      type: String,
      enum: ['active', 'left', 'removed'],
      default: 'active',
    },
    joinedAt: { type: Date, default: Date.now },
    leftAt: { type: Date },
    addedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    removedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    lastReadAt: { type: Date },
    lastReadMessageId: { type: Schema.Types.ObjectId, ref: 'Message' },
  },
  { timestamps: true, collection: 'conversation_members' }
);

conversationMemberSchema.index({ conversationId: 1, userId: 1 }, { unique: true });
conversationMemberSchema.index({ conversationId: 1, membershipStatus: 1 });
conversationMemberSchema.index({ userId: 1, membershipStatus: 1 });

export const ConversationMember = model<IConversationMember>(
  'ConversationMember',
  conversationMemberSchema
);

export interface IMessageAttachment {
  fileName: string;
  fileUrl: string;
  storageKey?: string;
  mimeType: string;
  sizeBytes: number;
}

export interface IMessageSystemEvent {
  type: 'member_left' | 'member_added' | 'member_removed' | 'member_joined';
  targetUserId?: Types.ObjectId;
  actorUserId?: Types.ObjectId;
}

export interface IMessage extends Document {
  conversationId: Types.ObjectId;
  senderId: Types.ObjectId; // User id, always derived from the authenticated user
  messageType: MessageType;
  content: string;
  replyToMessageId?: Types.ObjectId;
  editedAt?: Date;
  isDeleted?: boolean;
  deletedAt?: Date;
  attachmentMetadata?: IMessageAttachment;
  systemEvent?: IMessageSystemEvent;
  createdAt: Date;
  updatedAt: Date;
}

const messageAttachmentSchema = new Schema<IMessageAttachment>(
  {
    fileName: { type: String, required: true, trim: true, maxlength: 160 },
    fileUrl: { type: String, required: true, maxlength: 1000 },
    storageKey: { type: String, maxlength: 500 },
    mimeType: { type: String, required: true, maxlength: 120 },
    sizeBytes: { type: Number, required: true, min: 1 },
  },
  { _id: false }
);

const messageSchema = new Schema<IMessage>(
  {
    conversationId: { type: Schema.Types.ObjectId, ref: 'Conversation', required: true },
    senderId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    messageType: { type: String, enum: ['text', 'image', 'file', 'system'], default: 'text' },
    content: { type: String, trim: true, maxlength: 4000, default: '' },
    replyToMessageId: { type: Schema.Types.ObjectId, ref: 'Message' },
    editedAt: { type: Date },
    isDeleted: { type: Boolean, default: false },
    deletedAt: { type: Date },
    attachmentMetadata: { type: messageAttachmentSchema, default: undefined },
    systemEvent: {
      type: {
        type: String,
        enum: ['member_left', 'member_added', 'member_removed', 'member_joined'],
      },
      targetUserId: { type: Schema.Types.ObjectId, ref: 'User' },
      actorUserId: { type: Schema.Types.ObjectId, ref: 'User' },
    },
  },
  { timestamps: true, collection: 'messages' }
);

// Cursor pagination: newest first within a conversation.
messageSchema.index({ conversationId: 1, createdAt: -1, _id: -1 });
messageSchema.index({ senderId: 1, createdAt: -1 });

export const Message = model<IMessage>('Message', messageSchema);

export interface IMessageReaction extends Document {
  messageId: Types.ObjectId;
  conversationId: Types.ObjectId;
  userId: Types.ObjectId;
  emoji: ReactionEmoji;
  createdAt: Date;
  updatedAt: Date;
}

const messageReactionSchema = new Schema<IMessageReaction>(
  {
    messageId: { type: Schema.Types.ObjectId, ref: 'Message', required: true },
    conversationId: { type: Schema.Types.ObjectId, ref: 'Conversation', required: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    emoji: { type: String, enum: SUPPORTED_REACTION_EMOJIS, required: true },
  },
  { timestamps: true, collection: 'message_reactions' }
);

// Enforce at most one active reaction per user per message.
messageReactionSchema.index({ messageId: 1, userId: 1 }, { unique: true });
messageReactionSchema.index({ conversationId: 1, messageId: 1 });
messageReactionSchema.index({ userId: 1 });

export const MessageReaction = model<IMessageReaction>('MessageReaction', messageReactionSchema);
