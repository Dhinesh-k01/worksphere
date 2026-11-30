import { Types } from 'mongoose';
import { env } from '../config/env.js';
import { PERMISSIONS } from '../config/permissions.js';
import {
  Conversation,
  ConversationMember,
  IConversation,
  Message,
  MessageType,
  Project,
  Task,
} from '../models/index.js';
import {
  emitToConversation,
  emitToUser,
  emitToUsers,
  registerConversationAuthorizer,
  registerProjectAuthorizer,
} from '../sockets/socket.js';
import { AuthenticatedUser } from '../types/auth.types.js';
import { ApiError } from '../utils/ApiError.js';
import { accessService } from './access.service.js';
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

const messagePopulate = {
  path: 'senderId',
  select: 'firstName lastName email employeeId',
  populate: { path: 'employeeId', select: 'profilePhotoUrl designation' },
};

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
      return { conversation, participantUserIds: await this.participantUserIdsForProject(project) };
    }

    if (!accessService.hasPermission(user, PERMISSIONS.CHAT_TASK)) {
      throw new ApiError(403, 'You do not have permission to use task discussions');
    }
    const task = await Task.findById(conversation.taskId, {
      projectId: 1,
      assigneeId: 1,
      reporterId: 1,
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
        results.push(
          await this.upsertConversation(
            { conversationType: 'project', projectId: p._id },
            { title: p.name }
          )
        );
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

    const readStates = await ConversationMember.find(
      { conversationId: conversation._id, userId: { $ne: user.userId } },
      { userId: 1, lastReadAt: 1 }
    )
      .populate({ path: 'userId', select: 'firstName lastName' })
      .lean();

    return {
      items,
      hasMore,
      nextCursor: hasMore && items.length > 0 ? String(items[0]._id) : null,
      readStates,
    };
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

    // Sender identity always comes from the authenticated user, never the client.
    const created = await Message.create({
      conversationId: conversation._id,
      senderId: user.userId,
      messageType: input.messageType,
      content,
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
    emitToConversation(String(conversation._id), 'chat:message', {
      conversationId: String(conversation._id),
      message: populated,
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

    return populated;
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
}

export const chatService = new ChatService();
