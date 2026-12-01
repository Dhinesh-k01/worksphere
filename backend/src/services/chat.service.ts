import { Types } from 'mongoose';
import { env } from '../config/env.js';
import { PERMISSIONS } from '../config/permissions.js';
import {
  AuditLog,
  Conversation,
  ConversationMember,
  IConversation,
  IMessageSystemEvent,
  Message,
  MessageReaction,
  MessageType,
  Project,
  ReactionEmoji,
  Task,
  User,
} from '../models/index.js';
import {
  emitToConversation,
  emitToUser,
  emitToUsers,
  isUserOnline,
  registerConversationAuthorizer,
  registerProjectAuthorizer,
  removeUserFromConversationRoom,
} from '../sockets/socket.js';
import { AuthenticatedUser } from '../types/auth.types.js';
import { ApiError } from '../utils/ApiError.js';
import { accessService, toIdString } from './access.service.js';
import { notificationService } from './notification.service.js';
import { ALLOWED_UPLOAD_MIME_TYPES, MAX_UPLOAD_SIZE_BYTES } from './storage.service.js';

const IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const MAX_PAGE_SIZE = 50;

type ConversationLean = Pick<
  IConversation,
  'conversationType' | 'title' | 'lastMessage' | 'lastMessageAt' | 'messageCount' | 'createdAt' | 'updatedAt'
> & {
  _id: Types.ObjectId;
  projectId: Types.ObjectId;
  taskId?: Types.ObjectId;
};

interface AccessResult {
  conversation: ConversationLean;
  participantUserIds: string[];
}

export interface SendMessageInput {
  messageType: MessageType;
  content?: string;
  replyToMessageId?: string;
  attachment?: {
    fileName: string;
    fileUrl: string;
    storageKey?: string;
    mimeType: string;
    sizeBytes: number;
  };
}

const isDuplicateKeyError = (err: unknown) =>
  typeof err === 'object' && err !== null && (err as { code?: number }).code === 11000;

const messagePopulate = [
  {
    path: 'senderId',
    select: 'firstName lastName email employeeId',
    populate: { path: 'employeeId', select: 'profilePhotoUrl designation' },
  },
  {
    path: 'replyToMessageId',
    select: 'content messageType isDeleted senderId',
    populate: { path: 'senderId', select: 'firstName lastName' },
  },
];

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

export class ChatService {
  constructor() {
    registerConversationAuthorizer(async (user, conversationId) => {
      try {
        await this.authorize(user, conversationId);
        return true;
      } catch {
        return false;
      }
    });
    registerProjectAuthorizer(async (user, projectId) => {
      const project = await Project.findById(projectId, {
        managerId: 1,
        teamLeaderId: 1,
        memberIds: 1,
      }).lean();
      return accessService.canAccessProject(user, project);
    });
  }

  private async participantUserIdsForProject(project: {
    _id: unknown;
    managerId?: unknown;
    teamLeaderId?: unknown;
    memberIds?: unknown[];
  }) {
    const employeeIds = accessService.getProjectParticipantEmployeeIds(project as never);
    const map = await accessService.employeeIdsToUserIds(employeeIds);
    return Array.from(new Set(map.values()));
  }

  private async participantUserIdsForTask(task: {
    _id: unknown;
    projectId: unknown;
    assigneeId?: unknown;
    reporterId?: unknown;
  }) {
    const employeeIds = await accessService.getTaskParticipantEmployeeIds(task as never);
    const map = await accessService.employeeIdsToUserIds(employeeIds);
    return Array.from(new Set(map.values()));
  }

  /**
   * Authorization is evaluated against the live project/task membership on every
   * call. Non-participants get a 404 so conversation existence is not leaked.
   */
  async authorize(user: AuthenticatedUser, conversationId: string): Promise<AccessResult> {
    const conversation = await Conversation.findById(conversationId).lean<ConversationLean>();
    if (!conversation) throw new ApiError(404, 'Conversation not found');

    if (conversation.conversationType === 'project') {
      if (!accessService.hasPermission(user, PERMISSIONS.CHAT_PROJECT)) {
        throw new ApiError(403, 'You do not have permission to use project chat');
      }
      const project = await Project.findById(conversation.projectId, {
        managerId: 1,
        teamLeaderId: 1,
        memberIds: 1,
      }).lean();
      if (!project || !(await accessService.canAccessProject(user, project))) {
        throw new ApiError(404, 'Conversation not found');
      }
      const membership = await ConversationMember.findOne(
        { conversationId: conversation._id, userId: user.userId },
        { membershipStatus: 1 }
      ).lean();
      if (membership?.membershipStatus === 'left' || membership?.membershipStatus === 'removed') {
        throw new ApiError(403, 'You are no longer a member of this group conversation');
      }
      const allUsers = await this.participantUserIdsForProject(project);
      const inactiveMembers = await ConversationMember.find(
        { conversationId: conversation._id, membershipStatus: { $in: ['left', 'removed'] } },
        { userId: 1 }
      ).lean();
      const inactiveSet = new Set(inactiveMembers.map((m) => String(m.userId)));
      return {
        conversation,
        participantUserIds: allUsers.filter((uid) => !inactiveSet.has(uid)),
      };
    }

    if (!accessService.hasPermission(user, PERMISSIONS.CHAT_TASK)) {
      throw new ApiError(403, 'You do not have permission to use task discussions');
    }
    const task = await Task.findById(conversation.taskId, {
      projectId: 1,
      assigneeId: 1,
      reporterId: 1,
      assignedBy: 1,
      taskManagerId: 1,
      collaboratorIds: 1,
    }).lean();
    if (!task || !(await accessService.canAccessTaskDiscussion(user, task))) {
      throw new ApiError(404, 'Conversation not found');
    }
    return { conversation, participantUserIds: await this.participantUserIdsForTask(task) };
  }

  private async upsertConversation(
    filter: Record<string, unknown>,
    insert: Record<string, unknown>
  ): Promise<ConversationLean> {
    try {
      const conv = await Conversation.findOneAndUpdate(
        filter,
        { $setOnInsert: { ...filter, ...insert, messageCount: 0 } },
        { upsert: true, returnDocument: 'after' }
      ).lean<ConversationLean>();
      return conv!;
    } catch (err) {
      if (!isDuplicateKeyError(err)) throw err;
      return (await Conversation.findOne(filter).lean<ConversationLean>())!;
    }
  }

  async getProjectConversation(user: AuthenticatedUser, projectId: string) {
    if (!accessService.hasPermission(user, PERMISSIONS.CHAT_PROJECT)) {
      throw new ApiError(403, 'You do not have permission to use project chat');
    }
    const project = await Project.findById(projectId, {
      name: 1,
      code: 1,
      managerId: 1,
      teamLeaderId: 1,
      memberIds: 1,
    }).lean();
    if (!project || !(await accessService.canAccessProject(user, project))) {
      throw new ApiError(404, 'Project not found');
    }
    const conversation = await this.upsertConversation(
      { conversationType: 'project', projectId: project._id },
      { title: project.name }
    );
    const membership = await ConversationMember.findOne(
      { conversationId: conversation._id, userId: user.userId },
      { membershipStatus: 1 }
    ).lean();
    if (membership?.membershipStatus === 'left' || membership?.membershipStatus === 'removed') {
      throw new ApiError(403, 'You have left this group conversation. Ask a project manager to add you again.');
    }
    return this.describeConversation(user, conversation);
  }

  async getTaskConversation(user: AuthenticatedUser, taskId: string) {
    if (!accessService.hasPermission(user, PERMISSIONS.CHAT_TASK)) {
      throw new ApiError(403, 'You do not have permission to use task discussions');
    }
    const task = await Task.findById(taskId, {
      title: 1,
      projectId: 1,
      assigneeId: 1,
      reporterId: 1,
      assignedBy: 1,
      taskManagerId: 1,
      collaboratorIds: 1,
    }).lean();
    if (!task || !(await accessService.canAccessTaskDiscussion(user, task))) {
      throw new ApiError(404, 'Task discussion not found or you are not a participant');
    }
    const conversation = await this.upsertConversation(
      { conversationType: 'task', taskId: task._id },
      { title: task.title, projectId: task.projectId }
    );
    return this.describeConversation(user, conversation);
  }

  private async countUnread(conversationId: Types.ObjectId, userId: string) {
    const member = await ConversationMember.findOne(
      { conversationId, userId },
      { lastReadAt: 1 }
    ).lean();
    const filter: Record<string, unknown> = {
      conversationId,
      senderId: { $ne: new Types.ObjectId(userId) },
    };
    if (member?.lastReadAt) filter.createdAt = { $gt: member.lastReadAt };
    return Message.countDocuments(filter);
  }

  private async describeConversation(user: AuthenticatedUser, conversation: ConversationLean) {
    const [project, task, unreadCount] = await Promise.all([
      Project.findById(conversation.projectId, { name: 1, code: 1 }).lean(),
      conversation.taskId
        ? Task.findById(conversation.taskId, { title: 1, status: 1 }).lean()
        : Promise.resolve(null),
      this.countUnread(conversation._id, user.userId),
    ]);
    return {
      ...conversation,
      _id: String(conversation._id),
      project: project ? { _id: String(project._id), name: project.name, code: project.code } : null,
      task: task ? { _id: String(task._id), title: task.title, status: task.status } : null,
      unreadCount,
    };
  }

  /** Conversations the user participates in, with unread counts, newest activity first. */
  async listConversations(user: AuthenticatedUser) {
    const employeeId = await accessService.resolveEmployeeId(user);
    if (!employeeId) return [];
    const empObjectId = new Types.ObjectId(employeeId);
    const results: ConversationLean[] = [];

    if (accessService.hasPermission(user, PERMISSIONS.CHAT_PROJECT)) {
      const projects = await Project.find(accessService.participantProjectFilter(employeeId), {
        name: 1,
      })
        .limit(100)
        .lean();
      for (const p of projects) {
        const conv = await this.upsertConversation(
          { conversationType: 'project', projectId: p._id },
          { title: p.name }
        );
        const mem = await ConversationMember.findOne(
          { conversationId: conv._id, userId: user.userId },
          { membershipStatus: 1 }
        ).lean();
        if (mem?.membershipStatus === 'left' || mem?.membershipStatus === 'removed') {
          continue;
        }
        results.push(conv);
      }
    }

    if (accessService.hasPermission(user, PERMISSIONS.CHAT_TASK)) {
      const ledProjects = await Project.find(
        { $or: [{ managerId: empObjectId }, { teamLeaderId: empObjectId }] },
        { _id: 1 }
      ).lean();
      const tasks = await Task.find(
        {
          $or: [
            { assigneeId: empObjectId },
            { reporterId: empObjectId },
            { assignedBy: empObjectId },
            { taskManagerId: empObjectId },
            { collaboratorIds: empObjectId },
            { projectId: { $in: ledProjects.map((p) => p._id) } },
          ],
        },
        { _id: 1 }
      )
        .limit(500)
        .lean();
      const taskConversations = await Conversation.find({
        conversationType: 'task',
        taskId: { $in: tasks.map((t) => t._id) },
        lastMessageAt: { $exists: true },
      })
        .sort({ lastMessageAt: -1 })
        .limit(50)
        .lean<ConversationLean[]>();
      results.push(...taskConversations);
    }

    const described = await Promise.all(results.map((c) => this.describeConversation(user, c)));
    return described.sort((a, b) => {
      const at = a.lastMessageAt ? new Date(a.lastMessageAt).getTime() : 0;
      const bt = b.lastMessageAt ? new Date(b.lastMessageAt).getTime() : 0;
      return bt - at;
    });
  }

  async getTotalUnread(user: AuthenticatedUser) {
    const conversations = await this.listConversations(user);
    return conversations.reduce((sum, c) => sum + c.unreadCount, 0);
  }

  async listMessages(
    user: AuthenticatedUser,
    conversationId: string,
    options: { before?: string; limit?: number }
  ) {
    const { conversation } = await this.authorize(user, conversationId);
    const limit = Math.min(Math.max(options.limit ?? 30, 1), MAX_PAGE_SIZE);
    const filter: Record<string, unknown> = { conversationId: conversation._id };

    if (options.before) {
      const cursor = await Message.findOne(
        { _id: options.before, conversationId: conversation._id },
        { createdAt: 1 }
      ).lean();
      if (cursor) {
        filter.$or = [
          { createdAt: { $lt: cursor.createdAt } },
          { createdAt: cursor.createdAt, _id: { $lt: cursor._id } },
        ];
      }
    }

    const docs = await Message.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .limit(limit + 1)
      .populate(messagePopulate)
      .lean();
    const hasMore = docs.length > limit;
    const items = docs.slice(0, limit).reverse();
    const reactionsMap = await this.buildReactionsMap(items.map((m) => m._id as Types.ObjectId));
    const itemsWithReactions = items.map((m) => ({
      ...m,
      reactions: reactionsMap.get(String(m._id)) ?? [],
    }));

    const readStates = await ConversationMember.find(
      { conversationId: conversation._id, userId: { $ne: user.userId } },
      { userId: 1, lastReadAt: 1 }
    )
      .populate({ path: 'userId', select: 'firstName lastName' })
      .lean();

    return {
      items: itemsWithReactions,
      hasMore,
      nextCursor: hasMore && items.length > 0 ? String(items[0]._id) : null,
      readStates,
    };
  }

  private async buildReactionsMap(messageIds: Types.ObjectId[]): Promise<Map<string, ReactionSummary[]>> {
    const map = new Map<string, ReactionSummary[]>();
    if (messageIds.length === 0) return map;

    const docs = await MessageReaction.find({ messageId: { $in: messageIds } })
      .sort({ createdAt: 1 })
      .populate({
        path: 'userId',
        select: 'firstName lastName employeeId',
        populate: {
          path: 'employeeId',
          select: 'profilePhotoUrl designation departmentId',
          populate: { path: 'departmentId', select: 'name' },
        },
      })
      .lean();

    const byMessageAndEmoji = new Map<string, Map<ReactionEmoji, ReactionSummary>>();

    for (const doc of docs) {
      const msgId = String(doc.messageId);
      const userObj = doc.userId as unknown as {
        _id?: Types.ObjectId;
        firstName?: string;
        lastName?: string;
        employeeId?: {
          profilePhotoUrl?: string;
          designation?: string;
          departmentId?: { name?: string };
        } | null;
      } | null;
      if (!userObj?._id) continue;

      const uid = String(userObj._id);
      const firstName = userObj.firstName ?? '';
      const lastName = userObj.lastName ?? '';
      const name = `${firstName} ${lastName}`.trim() || 'Team Member';
      const initials = `${firstName[0] ?? ''}${lastName[0] ?? ''}`.toUpperCase() || '?';

      let emojiMap = byMessageAndEmoji.get(msgId);
      if (!emojiMap) {
        emojiMap = new Map();
        byMessageAndEmoji.set(msgId, emojiMap);
      }
      let summary = emojiMap.get(doc.emoji);
      if (!summary) {
        summary = { emoji: doc.emoji, count: 0, userIds: [], users: [] };
        emojiMap.set(doc.emoji, summary);
      }
      summary.count += 1;
      summary.userIds.push(uid);
      summary.users.push({
        userId: uid,
        name,
        initials,
        profilePhotoUrl: userObj.employeeId?.profilePhotoUrl,
        designation: userObj.employeeId?.designation,
        department: userObj.employeeId?.departmentId?.name,
      });
    }

    for (const [msgId, emojiMap] of byMessageAndEmoji.entries()) {
      map.set(msgId, Array.from(emojiMap.values()));
    }
    return map;
  }

  private validateMessage(input: SendMessageInput) {
    const content = (input.content ?? '').trim();
    if (input.messageType === 'text') {
      if (!content) throw new ApiError(400, 'Message cannot be empty');
      if (input.attachment) throw new ApiError(400, 'Text messages cannot include attachments');
      return { content, attachment: undefined };
    }

    const attachment = input.attachment;
    if (!attachment) throw new ApiError(400, 'An attachment is required for this message type');
    if (!env.awsRegion || !env.awsS3Bucket) {
      throw new ApiError(503, 'File attachments require AWS S3 to be configured');
    }
    if (!ALLOWED_UPLOAD_MIME_TYPES.has(attachment.mimeType)) {
      throw new ApiError(400, `Unsupported attachment type: ${attachment.mimeType}`);
    }
    if (input.messageType === 'image' && !IMAGE_MIME_TYPES.has(attachment.mimeType)) {
      throw new ApiError(400, 'Image messages must contain a JPEG, PNG, WEBP or GIF image');
    }
    if (attachment.sizeBytes <= 0 || attachment.sizeBytes > MAX_UPLOAD_SIZE_BYTES) {
      throw new ApiError(400, 'Attachments must be between 1 byte and 10 MB');
    }
    // Only accept files uploaded through our pre-signed chat upload flow.
    const allowedPrefix = `https://${env.awsS3Bucket}.s3.${env.awsRegion}.amazonaws.com/chat/`;
    if (!attachment.fileUrl.startsWith(allowedPrefix)) {
      throw new ApiError(400, 'Attachment URL is not a WorkSphere chat upload');
    }
    return { content, attachment };
  }

  async sendMessage(user: AuthenticatedUser, conversationId: string, input: SendMessageInput) {
    const { conversation, participantUserIds } = await this.authorize(user, conversationId);
    const { content, attachment } = this.validateMessage(input);

    let replyToId: Types.ObjectId | undefined;
    if (input.replyToMessageId) {
      const target = await Message.findOne({
        _id: input.replyToMessageId,
        conversationId: conversation._id,
      }).select('_id');
      if (!target) {
        throw new ApiError(404, 'Replied message not found in this conversation');
      }
      replyToId = target._id as Types.ObjectId;
    }

    // Sender identity always comes from the authenticated user, never the client.
    const created = await Message.create({
      conversationId: conversation._id,
      senderId: user.userId,
      messageType: input.messageType,
      content,
      replyToMessageId: replyToId,
      attachmentMetadata: attachment,
    });

    const senderName = `${user.firstName} ${user.lastName}`.trim();
    const preview =
      input.messageType === 'text'
        ? content.slice(0, 160)
        : `${input.messageType === 'image' ? '📷 Image' : '📎 File'}: ${attachment?.fileName ?? ''}`.slice(0, 160);

    await Promise.all([
      Conversation.updateOne(
        { _id: conversation._id },
        {
          $set: {
            lastMessage: {
              messageId: created._id,
              senderUserId: user.userId,
              senderName,
              preview,
              messageType: input.messageType,
              createdAt: created.createdAt,
            },
            lastMessageAt: created.createdAt,
          },
          $inc: { messageCount: 1 },
        }
      ),
      ConversationMember.updateOne(
        { conversationId: conversation._id, userId: user.userId },
        { $set: { lastReadAt: created.createdAt, lastReadMessageId: created._id } },
        { upsert: true }
      ),
    ]);

    const populated = await Message.findById(created._id).populate(messagePopulate).lean();
    const messageWithReactions = populated ? { ...populated, reactions: [] as ReactionSummary[] } : populated;
    emitToConversation(String(conversation._id), 'chat:message', {
      conversationId: String(conversation._id),
      message: messageWithReactions,
    });

    const others = participantUserIds.filter((id) => id !== user.userId);
    emitToUsers(others, 'chat:activity', {
      conversationId: String(conversation._id),
      conversationType: conversation.conversationType,
      title: conversation.title,
      projectId: String(conversation.projectId),
      taskId: conversation.taskId ? String(conversation.taskId) : null,
      senderName,
      preview,
      createdAt: created.createdAt,
    });

    return messageWithReactions;
  }

  async toggleReaction(
    user: AuthenticatedUser,
    conversationId: string,
    messageId: string,
    emoji: ReactionEmoji
  ) {
    const { conversation } = await this.authorize(user, conversationId);
    const msg = await Message.findOne(
      { _id: messageId, conversationId: conversation._id },
      { _id: 1 }
    ).lean();
    if (!msg) throw new ApiError(404, 'Message not found');

    const existing = await MessageReaction.findOne({
      messageId: msg._id,
      userId: user.userId,
    });

    let action: 'added' | 'updated' | 'removed';
    if (existing) {
      if (existing.emoji === emoji) {
        await MessageReaction.deleteOne({ _id: existing._id });
        action = 'removed';
      } else {
        existing.emoji = emoji;
        await existing.save();
        action = 'updated';
      }
    } else {
      try {
        await MessageReaction.create({
          messageId: msg._id,
          conversationId: conversation._id,
          userId: user.userId,
          emoji,
        });
        action = 'added';
      } catch (err) {
        if (!isDuplicateKeyError(err)) throw err;
        await MessageReaction.updateOne(
          { messageId: msg._id, userId: user.userId },
          { $set: { emoji } }
        );
        action = 'updated';
      }
    }

    const reactionsMap = await this.buildReactionsMap([msg._id as Types.ObjectId]);
    const reactions = reactionsMap.get(String(msg._id)) ?? [];

    emitToConversation(String(conversation._id), 'message:reaction:updated', {
      conversationId: String(conversation._id),
      messageId: String(msg._id),
      reactions,
      actorUserId: user.userId,
      emoji,
      action,
    });

    return {
      conversationId: String(conversation._id),
      messageId: String(msg._id),
      reactions,
      action,
    };
  }

  async removeReaction(
    user: AuthenticatedUser,
    conversationId: string,
    messageId: string
  ) {
    const { conversation } = await this.authorize(user, conversationId);
    const msg = await Message.findOne(
      { _id: messageId, conversationId: conversation._id },
      { _id: 1 }
    ).lean();
    if (!msg) throw new ApiError(404, 'Message not found');

    await MessageReaction.deleteOne({ messageId: msg._id, userId: user.userId });
    const reactionsMap = await this.buildReactionsMap([msg._id as Types.ObjectId]);
    const reactions = reactionsMap.get(String(msg._id)) ?? [];

    emitToConversation(String(conversation._id), 'message:reaction:updated', {
      conversationId: String(conversation._id),
      messageId: String(msg._id),
      reactions,
      actorUserId: user.userId,
      action: 'removed',
    });

    return {
      conversationId: String(conversation._id),
      messageId: String(msg._id),
      reactions,
      action: 'removed' as const,
    };
  }

  async editMessage(
    user: AuthenticatedUser,
    conversationId: string,
    messageId: string,
    content: string
  ) {
    const { conversation } = await this.authorize(user, conversationId);
    const msg = await Message.findOne({
      _id: messageId,
      conversationId: conversation._id,
    });
    if (!msg) throw new ApiError(404, 'Message not found');
    if (msg.messageType === 'system') {
      throw new ApiError(400, 'System messages cannot be edited');
    }
    if (msg.isDeleted) {
      throw new ApiError(400, 'Deleted messages cannot be edited');
    }
    if (String(msg.senderId) !== user.userId) {
      throw new ApiError(403, 'You can only edit your own messages');
    }

    msg.content = content.trim();
    msg.editedAt = new Date();
    await msg.save();

    const populated = await Message.findById(msg._id).populate(messagePopulate).lean();
    const reactionsMap = await this.buildReactionsMap([msg._id as Types.ObjectId]);
    const updated = populated
      ? { ...populated, reactions: reactionsMap.get(String(msg._id)) ?? [] }
      : populated;

    emitToConversation(String(conversation._id), 'chat:message:updated', {
      conversationId: String(conversation._id),
      message: updated,
    });

    return updated;
  }

  async deleteMessage(
    user: AuthenticatedUser,
    conversationId: string,
    messageId: string
  ) {
    const { conversation } = await this.authorize(user, conversationId);
    const msg = await Message.findOne({
      _id: messageId,
      conversationId: conversation._id,
    });
    if (!msg) throw new ApiError(404, 'Message not found');
    if (msg.messageType === 'system') {
      throw new ApiError(400, 'System messages cannot be deleted');
    }
    const isAdmin = user.roles.some((r) => r === 'super_admin' || r === 'admin');
    if (String(msg.senderId) !== user.userId && !isAdmin) {
      throw new ApiError(403, 'You can only delete your own messages');
    }

    msg.isDeleted = true;
    msg.deletedAt = new Date();
    msg.content = '';
    msg.attachmentMetadata = undefined;
    await msg.save();

    const populated = await Message.findById(msg._id).populate(messagePopulate).lean();
    const updated = populated ? { ...populated, reactions: [] as ReactionSummary[] } : populated;

    emitToConversation(String(conversation._id), 'chat:message:deleted', {
      conversationId: String(conversation._id),
      messageId: String(msg._id),
      message: updated,
    });

    return updated;
  }

  async markRead(user: AuthenticatedUser, conversationId: string) {
    const { conversation } = await this.authorize(user, conversationId);
    const latest = await Message.findOne({ conversationId: conversation._id }, { _id: 1, createdAt: 1 })
      .sort({ createdAt: -1, _id: -1 })
      .lean();
    const lastReadAt = latest?.createdAt ?? new Date();

    await ConversationMember.updateOne(
      { conversationId: conversation._id, userId: user.userId },
      { $set: { lastReadAt, lastReadMessageId: latest?._id } },
      { upsert: true }
    );

    emitToConversation(String(conversation._id), 'chat:read', {
      conversationId: String(conversation._id),
      userId: user.userId,
      userName: `${user.firstName} ${user.lastName}`.trim(),
      lastReadAt,
    });
    const totalUnread = await this.getTotalUnread(user);
    emitToUser(user.userId, 'chat:unread', { totalUnread });
    return { lastReadAt, totalUnread };
  }

  async getConversationMembers(user: AuthenticatedUser, conversationId: string) {
    const { conversation } = await this.authorize(user, conversationId);

    type PopulatedEmployee = {
      _id: Types.ObjectId;
      firstName?: string;
      lastName?: string;
      employeeCode?: string;
      designation?: string;
      profilePhotoUrl?: string;
      userId?: Types.ObjectId;
      departmentId?: { _id?: Types.ObjectId; name?: string } | null;
    } | null;

    const empPopulate = (path: string) => ({
      path,
      select: 'firstName lastName employeeCode designation profilePhotoUrl userId departmentId',
      populate: { path: 'departmentId', select: 'name' },
    });

    const mapMember = (
      emp: PopulatedEmployee,
      role: string,
      userMap: Map<string, string>,
      extras?: { isProjectManager?: boolean; isTeamLeader?: boolean; isTaskAssigner?: boolean; isAssignee?: boolean; isCollaborator?: boolean; isTaskManager?: boolean }
    ) => {
      if (!emp?._id) return null;
      const empId = String(emp._id);
      const firstName = emp.firstName ?? '';
      const lastName = emp.lastName ?? '';
      const name = `${firstName} ${lastName}`.trim() || 'Team Member';
      const initials = `${firstName[0] ?? ''}${lastName[0] ?? ''}`.toUpperCase() || '?';
      const uid = userMap.get(empId) ?? (emp.userId ? String(emp.userId) : undefined);
      return {
        employeeId: empId,
        userId: uid,
        name,
        initials,
        employeeCode: emp.employeeCode ?? '',
        profilePhotoUrl: emp.profilePhotoUrl,
        designation: emp.designation,
        department: emp.departmentId?.name,
        role,
        isOnline: uid ? isUserOnline(uid) : false,
        ...extras,
      };
    };

    if (conversation.conversationType === 'project') {
      const project = await Project.findById(conversation.projectId)
        .select('name code description status managerId teamLeaderId memberIds')
        .populate([
          empPopulate('managerId'),
          empPopulate('teamLeaderId'),
          empPopulate('memberIds'),
        ])
        .lean();
      if (!project) throw new ApiError(404, 'Project not found');

      const manager = project.managerId as unknown as PopulatedEmployee;
      const teamLeader = project.teamLeaderId as unknown as PopulatedEmployee;
      const rawMembers = (project.memberIds as unknown as PopulatedEmployee[]) ?? [];

      const allEmpIds = [
        manager?._id ? String(manager._id) : '',
        teamLeader?._id ? String(teamLeader._id) : '',
        ...rawMembers.map((m) => (m?._id ? String(m._id) : '')),
      ].filter(Boolean);
      const userMap = await accessService.employeeIdsToUserIds(allEmpIds);

      const inactiveRecords = await ConversationMember.find(
        { conversationId: conversation._id, membershipStatus: { $in: ['left', 'removed'] } },
        { userId: 1, membershipStatus: 1, leftAt: 1 }
      ).lean();
      const inactiveByUserId = new Map(
        inactiveRecords.map((r) => [String(r.userId), r])
      );

      const seen = new Set<string>();
      const members: NonNullable<ReturnType<typeof mapMember>>[] = [];
      const formerMembers: Array<NonNullable<ReturnType<typeof mapMember>> & { membershipStatus: string; leftAt?: Date }> = [];

      const pushUnique = (emp: PopulatedEmployee, role: string, extras?: Parameters<typeof mapMember>[3]) => {
        if (!emp?._id) return;
        const id = String(emp._id);
        if (seen.has(id)) return;
        seen.add(id);
        const mapped = mapMember(emp, role, userMap, extras);
        if (!mapped) return;
        const inactive = mapped.userId ? inactiveByUserId.get(mapped.userId) : undefined;
        if (inactive) {
          formerMembers.push({
            ...mapped,
            membershipStatus: inactive.membershipStatus,
            leftAt: inactive.leftAt,
          });
          return;
        }
        members.push(mapped);
      };

      pushUnique(manager, 'Project Manager', { isProjectManager: true });
      pushUnique(teamLeader, 'Team Leader', { isTeamLeader: true });
      for (const m of rawMembers) {
        pushUnique(m, 'Member');
      }

      const actorEmpId = await accessService.resolveEmployeeId(user);
      const currentUserMember = actorEmpId ? members.find((m) => m.employeeId === actorEmpId) : undefined;
      const canManageMembers = await accessService.canManageProjectMembers(user, {
        _id: project._id,
        managerId: manager?._id,
        teamLeaderId: teamLeader?._id,
        memberIds: rawMembers.map((m) => m?._id).filter(Boolean) as Types.ObjectId[],
      });

      return {
        conversationId: String(conversation._id),
        conversationType: 'project' as const,
        project: {
          _id: String(project._id),
          name: project.name,
          code: project.code,
          description: project.description ?? '',
          status: project.status,
        },
        task: null,
        totalMembers: members.length,
        currentUserRole: currentUserMember?.role ?? (canManageMembers ? 'Admin' : 'Observer'),
        canManageMembers,
        canLeaveGroup: Boolean(currentUserMember || members.some((m) => m.userId === user.userId)),
        members,
        formerMembers: canManageMembers ? formerMembers : [],
      };
    }

    const task = await Task.findById(conversation.taskId)
      .select('title status priority projectId assigneeId reporterId assignedBy taskManagerId collaboratorIds')
      .populate([
        empPopulate('assigneeId'),
        empPopulate('reporterId'),
        empPopulate('assignedBy'),
        empPopulate('taskManagerId'),
        empPopulate('collaboratorIds'),
      ])
      .lean();
    if (!task) throw new ApiError(404, 'Task not found');

    const project = await Project.findById(task.projectId)
      .select('name code description status managerId teamLeaderId')
      .populate([empPopulate('managerId'), empPopulate('teamLeaderId')])
      .lean();

    const assignee = task.assigneeId as unknown as PopulatedEmployee;
    const assigner = (task.assignedBy ?? task.reporterId) as unknown as PopulatedEmployee;
    const taskManager = task.taskManagerId as unknown as PopulatedEmployee;
    const collaborators = (task.collaboratorIds as unknown as PopulatedEmployee[]) ?? [];
    const projManager = (project?.managerId ?? null) as unknown as PopulatedEmployee;
    const projLeader = (project?.teamLeaderId ?? null) as unknown as PopulatedEmployee;

    const allEmpIds = [
      assignee?._id ? String(assignee._id) : '',
      assigner?._id ? String(assigner._id) : '',
      taskManager?._id ? String(taskManager._id) : '',
      projManager?._id ? String(projManager._id) : '',
      projLeader?._id ? String(projLeader._id) : '',
      ...collaborators.map((c) => (c?._id ? String(c._id) : '')),
    ].filter(Boolean);
    const userMap = await accessService.employeeIdsToUserIds(allEmpIds);

    const byEmp = new Map<string, NonNullable<ReturnType<typeof mapMember>> & { roles: string[] }>();
    const addRole = (
      emp: PopulatedEmployee,
      roleLabel: string,
      flag?: keyof NonNullable<ReturnType<typeof mapMember>>
    ) => {
      if (!emp?._id) return;
      const id = String(emp._id);
      let existing = byEmp.get(id);
      if (!existing) {
        const base = mapMember(emp, roleLabel, userMap);
        if (!base) return;
        existing = { ...base, roles: [roleLabel] };
        byEmp.set(id, existing);
      } else if (!existing.roles.includes(roleLabel)) {
        existing.roles.push(roleLabel);
        existing.role = existing.roles.join(' · ');
      }
      if (flag) {
        (existing as Record<string, unknown>)[flag] = true;
      }
    };

    addRole(projManager, 'Project Manager', 'isProjectManager');
    addRole(projLeader, 'Team Leader', 'isTeamLeader');
    addRole(taskManager, 'Task Manager', 'isTaskManager');
    addRole(assigner, 'Task Assigner', 'isTaskAssigner');
    addRole(assignee, 'Assignee', 'isAssignee');
    for (const c of collaborators) {
      addRole(c, 'Collaborator', 'isCollaborator');
    }

    const members = Array.from(byEmp.values());
    const actorEmpId = await accessService.resolveEmployeeId(user);
    const currentUserMember = actorEmpId ? members.find((m) => m.employeeId === actorEmpId) : undefined;
    const editPerm = await accessService.canEditTaskDetails(user, {
      _id: task._id,
      projectId: task.projectId,
      assigneeId: assignee?._id,
      reporterId: (task.reporterId as unknown as PopulatedEmployee)?._id,
      assignedBy: (task.assignedBy as unknown as PopulatedEmployee)?._id,
      taskManagerId: taskManager?._id,
      collaboratorIds: collaborators.map((c) => c?._id).filter(Boolean) as Types.ObjectId[],
    });

    return {
      conversationId: String(conversation._id),
      conversationType: 'task' as const,
      project: project
        ? {
            _id: String(project._id),
            name: project.name,
            code: project.code,
            description: project.description ?? '',
            status: project.status,
          }
        : null,
      task: {
        _id: String(task._id),
        title: task.title,
        status: task.status,
        priority: task.priority,
        assignerName: assigner ? `${assigner.firstName ?? ''} ${assigner.lastName ?? ''}`.trim() : null,
        assigneeName: assignee ? `${assignee.firstName ?? ''} ${assignee.lastName ?? ''}`.trim() : null,
      },
      totalMembers: members.length,
      currentUserRole: currentUserMember?.role ?? (editPerm.allowed ? 'Manager' : 'Participant'),
      canManageMembers: editPerm.allowed,
      canLeaveGroup: false,
      members,
      formerMembers: [],
    };
  }

  async createSystemMessage(
    conversationId: string,
    actorUserId: string,
    content: string,
    systemEvent: IMessageSystemEvent
  ) {
    const convObjId = new Types.ObjectId(conversationId);
    const created = await Message.create({
      conversationId: convObjId,
      senderId: new Types.ObjectId(actorUserId),
      messageType: 'system',
      content,
      systemEvent,
    });

    await Conversation.updateOne(
      { _id: convObjId },
      {
        $set: {
          lastMessage: {
            messageId: created._id,
            senderUserId: new Types.ObjectId(actorUserId),
            senderName: 'System',
            preview: content.slice(0, 160),
            messageType: 'system',
            createdAt: created.createdAt,
          },
          lastMessageAt: created.createdAt,
        },
        $inc: { messageCount: 1 },
      }
    );

    const populated = await Message.findById(created._id).populate(messagePopulate).lean();
    const messageWithReactions = populated ? { ...populated, reactions: [] as ReactionSummary[] } : populated;
    emitToConversation(conversationId, 'chat:message', {
      conversationId,
      message: messageWithReactions,
    });
    emitToConversation(conversationId, 'conversation:system-message:created', {
      conversationId,
      message: messageWithReactions,
    });
    return messageWithReactions;
  }

  async leaveConversation(user: AuthenticatedUser, conversationId: string) {
    const { conversation, participantUserIds } = await this.authorize(user, conversationId);
    if (conversation.conversationType !== 'project') {
      throw new ApiError(400, 'You can only leave project group conversations');
    }

    const now = new Date();
    await ConversationMember.findOneAndUpdate(
      { conversationId: conversation._id, userId: user.userId },
      {
        $set: { membershipStatus: 'left', leftAt: now },
        $setOnInsert: { joinedAt: now },
      },
      { upsert: true, returnDocument: 'after' }
    );

    // Immediately evict this user's sockets from the conversation room.
    removeUserFromConversationRoom(user.userId, conversationId);

    const userName = `${user.firstName} ${user.lastName}`.trim() || 'A member';
    const systemMessage = await this.createSystemMessage(
      conversationId,
      user.userId,
      `${userName} left the group.`,
      {
        type: 'member_left',
        targetUserId: new Types.ObjectId(user.userId),
        actorUserId: new Types.ObjectId(user.userId),
      }
    );

    await AuditLog.create({
      actorUserId: new Types.ObjectId(user.userId),
      action: 'chat.member_left',
      entityType: 'Conversation',
      entityId: conversation._id,
      metadata: {
        conversationId,
        projectId: String(conversation.projectId),
        userName,
      },
    });

    emitToConversation(conversationId, 'conversation:member:left', {
      conversationId,
      userId: user.userId,
      userName,
    });
    emitToConversation(conversationId, 'conversation:members:updated', { conversationId });
    emitToUser(user.userId, 'conversation:member:updated', {
      conversationId,
      revoked: true,
      left: true,
    });

    const remainingUsers = participantUserIds.filter((uid) => uid !== user.userId);
    emitToUsers(remainingUsers, 'conversation:members:updated', { conversationId });

    return { conversationId, leftAt: now, systemMessage };
  }

  async readdMember(user: AuthenticatedUser, conversationId: string, targetUserId: string) {
    const conversation = await Conversation.findById(conversationId).lean<ConversationLean>();
    if (!conversation || conversation.conversationType !== 'project') {
      throw new ApiError(404, 'Project conversation not found');
    }

    const project = await Project.findById(conversation.projectId, {
      name: 1,
      code: 1,
      managerId: 1,
      teamLeaderId: 1,
      memberIds: 1,
    }).lean();
    if (!project || !(await accessService.canManageProjectMembers(user, project))) {
      throw new ApiError(403, 'Only authorized project managers or team leaders can re-add members');
    }

    const targetUser = await User.findById(targetUserId, {
      _id: 1,
      firstName: 1,
      lastName: 1,
      isActive: 1,
      employeeId: 1,
    }).lean();
    if (!targetUser || !targetUser.isActive) {
      throw new ApiError(404, 'Target user not found or inactive');
    }

    const now = new Date();
    await ConversationMember.findOneAndUpdate(
      { conversationId: conversation._id, userId: targetUser._id },
      {
        $set: {
          membershipStatus: 'active',
          joinedAt: now,
          addedBy: new Types.ObjectId(user.userId),
        },
        $unset: { leftAt: 1, removedBy: 1 },
      },
      { upsert: true, returnDocument: 'after' }
    );

    const targetName = `${targetUser.firstName} ${targetUser.lastName}`.trim() || 'A member';
    const systemMessage = await this.createSystemMessage(
      conversationId,
      user.userId,
      `${targetName} was added to the group.`,
      {
        type: 'member_added',
        targetUserId: targetUser._id,
        actorUserId: new Types.ObjectId(user.userId),
      }
    );

    await AuditLog.create({
      actorUserId: new Types.ObjectId(user.userId),
      action: 'chat.member_added',
      entityType: 'Conversation',
      entityId: conversation._id,
      metadata: {
        conversationId,
        targetUserId,
        targetName,
      },
    });

    if (targetUserId !== user.userId) {
      await notificationService.notifyUser({
        recipientUserId: targetUserId,
        title: 'Added to Project Chat',
        message: `You were added back to the ${project.name} project chat.`,
        type: 'project_assigned',
        entityType: 'Conversation',
        entityId: conversationId,
        actionUrl: `/chat?c=${conversationId}`,
        actionLabel: 'Open Chat',
      });
    }

    emitToConversation(conversationId, 'conversation:member:added', {
      conversationId,
      userId: targetUserId,
      userName: targetName,
    });
    emitToConversation(conversationId, 'conversation:members:updated', { conversationId });
    emitToUser(targetUserId, 'conversation:member:updated', { conversationId, restored: true });

    return { conversationId, userId: targetUserId, systemMessage };
  }
}

export const chatService = new ChatService();
