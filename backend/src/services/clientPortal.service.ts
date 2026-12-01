import { PERMISSIONS } from '../config/permissions.js';
import {
  Client,
  Project,
  ProjectDocument,
  ProjectMilestone,
  Ticket,
  User,
} from '../models/index.js';
import { AuthenticatedUser } from '../types/auth.types.js';
import { ApiError } from '../utils/ApiError.js';
import { invitationService } from './invitation.service.js';
import { isStorageConfigured, storageService } from './storage.service.js';
import { ticketService } from './ticket.service.js';

export const resolvePortalClientScope = (
  userClientId: string | undefined | null,
  requestedClientId: string | undefined | null,
  canManage: boolean
): string => {
  if (userClientId) {
    if (requestedClientId && requestedClientId !== userClientId && !canManage) {
      throw new ApiError(403, 'Cross-client portal access is forbidden');
    }
    if (canManage && requestedClientId) {
      return requestedClientId;
    }
    return userClientId;
  }

  if (canManage && requestedClientId) {
    return requestedClientId;
  }

  if (canManage) {
    throw new ApiError(400, 'Select a client to preview the Client Portal');
  }

  throw new ApiError(403, 'Your account is not linked to a client organization');
};

export interface SanitizableTicket {
  _id: unknown;
  ticketId: string;
  subject: string;
  description: string;
  category: string;
  priority: string;
  status: string;
  projectId?: unknown;
  slaDueAt?: Date | string | null;
  resolutionDetails?: string;
  comments?: Array<{
    _id?: unknown;
    body: string;
    isInternal?: boolean;
    authorUserId?: unknown;
    createdAt: Date | string;
  }>;
  createdAt: Date | string;
  updatedAt: Date | string;
}

export const sanitizeClientTicket = <T extends SanitizableTicket>(ticket: T) => ({
  _id: ticket._id,
  ticketId: ticket.ticketId,
  subject: ticket.subject,
  description: ticket.description,
  category: ticket.category,
  priority: ticket.priority,
  status: ticket.status,
  projectId: ticket.projectId ?? null,
  slaDueAt: ticket.slaDueAt ?? null,
  resolutionDetails: ticket.resolutionDetails ?? '',
  comments: (ticket.comments || []).filter((c) => !c.isInternal),
  createdAt: ticket.createdAt,
  updatedAt: ticket.updatedAt,
});

export class ClientPortalService {
  private async resolveClientId(actor: AuthenticatedUser, requestedClientId?: string): Promise<string> {
    const canManage =
      actor.permissions.includes(PERMISSIONS.CLIENT_PORTAL_MANAGE) ||
      actor.permissions.includes(PERMISSIONS.CLIENT_READ);

    let linkedClientId = actor.clientId;
    if (!linkedClientId) {
      const userDoc = await User.findById(actor.userId).select('clientId').lean();
      linkedClientId = userDoc?.clientId ? String(userDoc.clientId) : undefined;
    }

    return resolvePortalClientScope(linkedClientId, requestedClientId, canManage);
  }

  async getOverview(actor: AuthenticatedUser, requestedClientId?: string) {
    const clientId = await this.resolveClientId(actor, requestedClientId);
    const client = await Client.findById(clientId)
      .select('clientId companyName status primaryContactName primaryContactEmail industry')
      .lean();
    if (!client) throw new ApiError(404, 'Client not found');

    const projects = await Project.find({ clientId, isArchived: false })
      .select('name code status priority startDate endDate progress')
      .sort({ createdAt: -1 })
      .lean();
    const projectIds = projects.map((p) => p._id);

    const [milestones, sharedDocsCount, openTicketsCount] = await Promise.all([
      ProjectMilestone.find({ projectId: { $in: projectIds }, clientVisible: true })
        .select('projectId title description dueDate completedAt status order')
        .sort({ order: 1, dueDate: 1 })
        .lean(),
      ProjectDocument.countDocuments({
        projectId: { $in: projectIds },
        clientVisible: true,
        isArchived: false,
      }),
      Ticket.countDocuments({
        clientId,
        status: { $nin: ['resolved', 'closed'] },
      }),
    ]);

    const milestonesByProject = new Map<string, typeof milestones>();
    for (const m of milestones) {
      const pid = String(m.projectId);
      const list = milestonesByProject.get(pid) || [];
      list.push(m);
      milestonesByProject.set(pid, list);
    }

    return {
      client,
      summary: {
        activeProjects: projects.filter((p) => p.status === 'active').length,
        totalProjects: projects.length,
        sharedDocuments: sharedDocsCount,
        openTickets: openTicketsCount,
      },
      projects: projects.map((p) => ({
        ...p,
        milestones: milestonesByProject.get(String(p._id)) || [],
      })),
    };
  }

  async listDocuments(
    actor: AuthenticatedUser,
    query: { clientId?: string; projectId?: string; page?: number; limit?: number }
  ) {
    const clientId = await this.resolveClientId(actor, query.clientId);
    const projects = await Project.find({ clientId, isArchived: false }).select('_id name code').lean();
    const allowedProjectIds = projects.map((p) => String(p._id));

    if (query.projectId && !allowedProjectIds.includes(query.projectId)) {
      throw new ApiError(403, 'Project does not belong to your client account');
    }

    const filter: Record<string, unknown> = {
      projectId: query.projectId ? query.projectId : { $in: allowedProjectIds },
      clientVisible: true,
      isArchived: false,
    };

    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));

    const [items, total] = await Promise.all([
      ProjectDocument.find(filter)
        .select('projectId name description fileUrl s3Key mimeType sizeBytes currentVersion createdAt updatedAt')
        .populate('projectId', 'name code')
        .sort({ updatedAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      ProjectDocument.countDocuments(filter),
    ]);

    const totalPages = Math.max(1, Math.ceil(total / limit));
    return {
      items,
      meta: {
        page,
        limit,
        totalItems: total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1,
      },
    };
  }

  async getDocumentDownloadUrl(
    actor: AuthenticatedUser,
    documentId: string,
    requestedClientId?: string
  ) {
    const clientId = await this.resolveClientId(actor, requestedClientId);
    const doc = await ProjectDocument.findOne({
      _id: documentId,
      clientVisible: true,
      isArchived: false,
    }).lean();
    if (!doc) throw new ApiError(404, 'Shared document not found');

    const project = await Project.findOne({ _id: doc.projectId, clientId }).select('_id').lean();
    if (!project) throw new ApiError(403, 'Document does not belong to your client account');

    if (doc.s3Key && isStorageConfigured()) {
      const signedUrl = await storageService.createPresignedDownloadUrl(doc.s3Key);
      return { downloadUrl: signedUrl, fileName: doc.name };
    }
    return { downloadUrl: doc.fileUrl, fileName: doc.name };
  }

  async listTickets(
    actor: AuthenticatedUser,
    query: { clientId?: string; status?: string; page?: number; limit?: number }
  ) {
    const clientId = await this.resolveClientId(actor, query.clientId);
    const filter: Record<string, unknown> = { clientId };
    if (query.status) filter.status = query.status;

    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));

    const [items, total] = await Promise.all([
      Ticket.find(filter)
        .populate('projectId', 'name code')
        .populate('comments.authorUserId', 'firstName lastName')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Ticket.countDocuments(filter),
    ]);

    const totalPages = Math.max(1, Math.ceil(total / limit));
    return {
      items: items.map((t) => sanitizeClientTicket(t as unknown as SanitizableTicket)),
      meta: {
        page,
        limit,
        totalItems: total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1,
      },
    };
  }

  async createTicket(
    actor: AuthenticatedUser,
    payload: {
      clientId?: string;
      projectId?: string | null;
      category?: string;
      priority?: string;
      subject: string;
      description: string;
    }
  ) {
    const clientId = await this.resolveClientId(actor, payload.clientId);
    if (payload.projectId) {
      const project = await Project.findOne({ _id: payload.projectId, clientId })
        .select('_id')
        .lean();
      if (!project) throw new ApiError(403, 'Selected project does not belong to this client');
    }

    const created = await ticketService.createTicket(
      {
        subject: payload.subject,
        description: payload.description,
        category: payload.category as never,
        priority: payload.priority as never,
        projectId: payload.projectId || undefined,
        clientId,
      },
      actor,
      {}
    );

    return sanitizeClientTicket(created as unknown as SanitizableTicket);
  }

  async addTicketComment(
    actor: AuthenticatedUser,
    ticketId: string,
    body: string,
    requestedClientId?: string
  ) {
    const clientId = await this.resolveClientId(actor, requestedClientId);
    const ticket = await Ticket.findOne({ _id: ticketId, clientId }).select('_id').lean();
    if (!ticket) throw new ApiError(404, 'Ticket not found');

    const updated = await ticketService.addComment(
      ticketId,
      { body, isInternal: false },
      actor
    );
    return sanitizeClientTicket(updated as unknown as SanitizableTicket);
  }

  async provisionClientUser(
    actor: AuthenticatedUser,
    payload: {
      clientId: string;
      email: string;
      firstName: string;
      lastName?: string;
    }
  ) {
    return invitationService.createClientInvite(
      {
        clientId: payload.clientId,
        email: payload.email,
        firstName: payload.firstName,
        lastName: payload.lastName,
      },
      actor
    );
  }
}

export const clientPortalService = new ClientPortalService();
