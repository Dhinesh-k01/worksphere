import { Types } from 'mongoose';
import { PERMISSIONS } from '../config/permissions.js';
import { Client, Employee, Project, Ticket } from '../models/index.js';
import { TicketCategory, TicketPriority, TicketStatus } from '../models/Ticket.model.js';
import { auditLogRepository } from '../repositories/auditLog.repository.js';
import { ticketRepository } from '../repositories/ticket.repository.js';
import { AuthenticatedUser } from '../types/auth.types.js';
import { PaginationOptions } from '../types/pagination.types.js';
import { ApiError } from '../utils/ApiError.js';
import { escapeRegex } from '../utils/regex.js';
import { accessService } from './access.service.js';
import { RequestMeta } from './auth.service.js';
import { notificationService } from './notification.service.js';

export const DEFAULT_SLA_MINUTES_BY_PRIORITY: Record<TicketPriority, number> = {
  critical: 240, // 4h
  high: 480, // 8h
  medium: 1440, // 24h
  low: 2880, // 48h
};

export const computeSlaDueAt = (
  createdAt: Date,
  priority: TicketPriority,
  policyMap: Record<TicketPriority, number> = DEFAULT_SLA_MINUTES_BY_PRIORITY
): { slaMinutes: number; slaDueAt: Date } => {
  const slaMinutes = policyMap[priority] ?? DEFAULT_SLA_MINUTES_BY_PRIORITY.medium;
  return {
    slaMinutes,
    slaDueAt: new Date(createdAt.getTime() + slaMinutes * 60 * 1000),
  };
};

export const isTicketOverdue = (
  ticket: { status: TicketStatus; slaDueAt?: Date | null; dueDate?: Date | null },
  now: Date = new Date()
): boolean => {
  if (ticket.status === 'resolved' || ticket.status === 'closed') return false;
  if (ticket.slaDueAt && new Date(ticket.slaDueAt) < now) return true;
  if (ticket.dueDate && new Date(ticket.dueDate) < now) return true;
  return false;
};

const POPULATE_TICKET = [
  { path: 'projectId', select: 'name code' },
  { path: 'clientId', select: 'clientId companyName' },
  { path: 'raisedByUserId', select: 'firstName lastName email' },
  { path: 'assignedEmployeeId', select: 'firstName lastName employeeCode email' },
  { path: 'comments.authorUserId', select: 'firstName lastName email' },
  { path: 'history.actorUserId', select: 'firstName lastName email' },
];

export class TicketService {
  private async generateNextTicketId(): Promise<string> {
    const latest = await ticketRepository.findLatestTicketId();
    if (!latest) return 'TKT-0001';
    const match = /^TKT-(\d+)$/.exec(latest);
    const nextNum = match ? parseInt(match[1], 10) + 1 : 1;
    return `TKT-${String(nextNum).padStart(4, '0')}`;
  }

  private sanitizeCommentsForActor<T extends { comments?: Array<{ isInternal?: boolean }> }>(
    ticket: T,
    actor: AuthenticatedUser
  ): T {
    if (accessService.hasPermission(actor, PERMISSIONS.TICKET_INTERNAL_NOTES)) {
      return ticket;
    }
    return {
      ...ticket,
      comments: (ticket.comments ?? []).filter((c) => !c.isInternal),
    };
  }

  async listTickets(
    actor: AuthenticatedUser,
    pagination: PaginationOptions,
    filters: {
      view?: 'my' | 'assigned' | 'project' | 'client' | 'overdue' | 'resolved' | 'all';
      status?: TicketStatus;
      priority?: TicketPriority;
      category?: TicketCategory;
      projectId?: string;
      clientId?: string;
    } = {}
  ) {
    const query: Record<string, unknown> = {};
    const empId = await accessService.resolveEmployeeId(actor);
    const canSeeAll =
      accessService.hasPermission(actor, PERMISSIONS.TICKET_ASSIGN) ||
      accessService.canViewAllProjects(actor);

    const view = filters.view ?? 'my';
    if (view === 'my') {
      query.raisedByUserId = new Types.ObjectId(actor.userId);
    } else if (view === 'assigned') {
      query.assignedEmployeeId = empId ? new Types.ObjectId(empId) : { $in: [] };
    } else if (view === 'overdue') {
      const now = new Date();
      query.status = { $nin: ['resolved', 'closed'] };
      query.$or = [{ slaDueAt: { $lt: now } }, { dueDate: { $lt: now } }];
      if (!canSeeAll) {
        query.$and = [
          {
            $or: [
              { raisedByUserId: new Types.ObjectId(actor.userId) },
              ...(empId ? [{ assignedEmployeeId: new Types.ObjectId(empId) }] : []),
            ],
          },
        ];
      }
    } else if (view === 'resolved') {
      query.status = { $in: ['resolved', 'closed'] };
      if (!canSeeAll) {
        query.$or = [
          { raisedByUserId: new Types.ObjectId(actor.userId) },
          ...(empId ? [{ assignedEmployeeId: new Types.ObjectId(empId) }] : []),
        ];
      }
    } else if (view === 'project') {
      if (filters.projectId) query.projectId = new Types.ObjectId(filters.projectId);
      else query.projectId = { $ne: null };
    } else if (view === 'client') {
      if (filters.clientId) query.clientId = new Types.ObjectId(filters.clientId);
      else query.clientId = { $ne: null };
    } else if (view === 'all' && !canSeeAll) {
      query.$or = [
        { raisedByUserId: new Types.ObjectId(actor.userId) },
        ...(empId ? [{ assignedEmployeeId: new Types.ObjectId(empId) }] : []),
      ];
    }

    if (filters.status && view !== 'overdue' && view !== 'resolved') query.status = filters.status;
    if (filters.priority) query.priority = filters.priority;
    if (filters.category) query.category = filters.category;
    if (filters.projectId && view !== 'project') query.projectId = new Types.ObjectId(filters.projectId);
    if (filters.clientId && view !== 'client') query.clientId = new Types.ObjectId(filters.clientId);

    if (pagination.search) {
      const rx = escapeRegex(pagination.search);
      const searchCond = {
        $or: [
          { ticketId: { $regex: rx, $options: 'i' } },
          { subject: { $regex: rx, $options: 'i' } },
          { description: { $regex: rx, $options: 'i' } },
        ],
      };
      if (query.$and) {
        (query.$and as unknown[]).push(searchCond);
      } else if (query.$or) {
        query.$and = [{ $or: query.$or }, searchCond];
        delete query.$or;
      } else {
        Object.assign(query, searchCond);
      }
    }

    const result = await ticketRepository.findPaginated(query, pagination, {
      populate: POPULATE_TICKET,
    });
    return {
      ...result,
      items: result.items.map((t) => this.sanitizeCommentsForActor(t as never, actor)),
    };
  }

  async getTicketById(id: string, actor: AuthenticatedUser) {
    const ticket = await ticketRepository.findById(id, { populate: POPULATE_TICKET });
    if (!ticket) throw new ApiError(404, 'Ticket not found');
    return this.sanitizeCommentsForActor(ticket as never, actor);
  }

  async createTicket(
    input: {
      subject: string;
      description: string;
      category?: TicketCategory;
      priority?: TicketPriority;
      projectId?: string | null;
      clientId?: string | null;
      dueDate?: Date | null;
      assignedEmployeeId?: string | null;
      assignedTeam?: string;
    },
    actor: AuthenticatedUser,
    meta: RequestMeta
  ) {
    if (input.projectId) {
      const projExists = await Project.exists({ _id: input.projectId });
      if (!projExists) throw new ApiError(404, 'Referenced project not found');
    }
    if (input.clientId) {
      const clientExists = await Client.exists({ _id: input.clientId });
      if (!clientExists) throw new ApiError(404, 'Referenced client not found');
    }
    if (input.assignedEmployeeId) {
      const empExists = await Employee.exists({ _id: input.assignedEmployeeId });
      if (!empExists) throw new ApiError(404, 'Assigned employee not found');
    }

    const ticketId = await this.generateNextTicketId();
    const now = new Date();
    const priority: TicketPriority = input.priority ?? 'medium';
    const { slaMinutes, slaDueAt } = computeSlaDueAt(now, priority);
    const initialStatus: TicketStatus = input.assignedEmployeeId ? 'assigned' : 'open';

    const created = await ticketRepository.create({
      ticketId,
      subject: input.subject.trim(),
      description: input.description.trim(),
      category: input.category ?? 'support',
      priority,
      projectId: input.projectId ? (new Types.ObjectId(input.projectId) as unknown as never) : null,
      clientId: input.clientId ? (new Types.ObjectId(input.clientId) as unknown as never) : null,
      raisedByUserId: new Types.ObjectId(actor.userId) as unknown as never,
      raisedByType: 'employee',
      assignedEmployeeId: input.assignedEmployeeId
        ? (new Types.ObjectId(input.assignedEmployeeId) as unknown as never)
        : null,
      assignedTeam: input.assignedTeam?.trim() ?? '',
      status: initialStatus,
      dueDate: input.dueDate ?? null,
      slaMinutes,
      slaDueAt,
      history: [
        {
          action: 'created',
          toStatus: initialStatus,
          toPriority: priority,
          note: 'Ticket raised',
          actorUserId: new Types.ObjectId(actor.userId),
          actorAt: now,
        },
      ],
    });

    await auditLogRepository.create({
      actorUserId: actor.userId as unknown as never,
      action: 'ticket.create',
      entityType: 'Ticket',
      entityId: created._id as never,
      metadata: { ticketId, priority, category: input.category ?? 'support' },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    if (input.assignedEmployeeId) {
      const userMap = await accessService.employeeIdsToUserIds([input.assignedEmployeeId]);
      const targetUserId = userMap.get(input.assignedEmployeeId);
      if (targetUserId) {
        await notificationService.notifyUser({
          recipientUserId: targetUserId,
          title: `Ticket Assigned: ${ticketId}`,
          message: `${input.subject.trim()} (${priority.toUpperCase()})`,
          type: 'system',
          entityType: 'Ticket',
          entityId: String(created._id),
          actionUrl: '/tickets',
          actionLabel: 'View Ticket',
        });
      }
    }

    return this.getTicketById(String(created._id), actor);
  }

  async updateTicket(
    id: string,
    input: {
      subject?: string;
      description?: string;
      category?: TicketCategory;
      priority?: TicketPriority;
      status?: TicketStatus;
      dueDate?: Date | null;
      resolutionDetails?: string;
      note?: string;
    },
    actor: AuthenticatedUser,
    meta: RequestMeta
  ) {
    const ticket = await Ticket.findById(id);
    if (!ticket) throw new ApiError(404, 'Ticket not found');

    const prevStatus = ticket.status;
    const prevPriority = ticket.priority;

    if (input.subject !== undefined) ticket.subject = input.subject.trim();
    if (input.description !== undefined) ticket.description = input.description.trim();
    if (input.category !== undefined) ticket.category = input.category;
    if (input.dueDate !== undefined) ticket.dueDate = input.dueDate;
    if (input.resolutionDetails !== undefined) {
      ticket.resolutionDetails = input.resolutionDetails.trim();
    }

    if (input.priority !== undefined && input.priority !== prevPriority) {
      ticket.priority = input.priority;
      const { slaMinutes, slaDueAt } = computeSlaDueAt(ticket.createdAt, input.priority);
      ticket.slaMinutes = slaMinutes;
      ticket.slaDueAt = slaDueAt;
    }

    if (input.status !== undefined && input.status !== prevStatus) {
      ticket.status = input.status;
      if (input.status === 'resolved') {
        ticket.resolvedAt = new Date();
      } else if (input.status === 'closed') {
        ticket.closedAt = new Date();
      } else if (input.status === 'reopened') {
        ticket.reopenCount = (ticket.reopenCount ?? 0) + 1;
        ticket.resolvedAt = null;
        ticket.closedAt = null;
      }
    }

    ticket.history.unshift({
      action:
        input.status && input.status !== prevStatus
          ? input.status === 'reopened'
            ? 'reopened'
            : 'status_changed'
          : 'updated',
      fromStatus: prevStatus,
      toStatus: ticket.status,
      fromPriority: prevPriority,
      toPriority: ticket.priority,
      note: input.note?.trim() ?? input.resolutionDetails?.trim() ?? '',
      actorUserId: new Types.ObjectId(actor.userId),
      actorAt: new Date(),
    });

    await ticket.save();

    await auditLogRepository.create({
      actorUserId: actor.userId as unknown as never,
      action: 'ticket.update',
      entityType: 'Ticket',
      entityId: id as unknown as never,
      metadata: { prevStatus, newStatus: ticket.status, prevPriority, newPriority: ticket.priority },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    if (String(ticket.raisedByUserId) !== actor.userId && input.status && input.status !== prevStatus) {
      await notificationService.notifyUser({
        recipientUserId: String(ticket.raisedByUserId),
        title: `Ticket ${ticket.ticketId} Updated`,
        message: `Status changed from ${prevStatus.replace(/_/g, ' ')} to ${ticket.status.replace(/_/g, ' ')}.`,
        type: 'system',
        entityType: 'Ticket',
        entityId: id,
        actionUrl: '/tickets',
        actionLabel: 'View Ticket',
      });
    }

    return this.getTicketById(id, actor);
  }

  async assignTicket(
    id: string,
    input: { assignedEmployeeId: string | null; assignedTeam?: string; note?: string },
    actor: AuthenticatedUser,
    meta: RequestMeta
  ) {
    const ticket = await Ticket.findById(id);
    if (!ticket) throw new ApiError(404, 'Ticket not found');

    if (input.assignedEmployeeId) {
      const empExists = await Employee.exists({ _id: input.assignedEmployeeId });
      if (!empExists) throw new ApiError(404, 'Assigned employee not found');
    }

    const prevStatus = ticket.status;
    ticket.assignedEmployeeId = input.assignedEmployeeId
      ? new Types.ObjectId(input.assignedEmployeeId)
      : null;
    if (input.assignedTeam !== undefined) ticket.assignedTeam = input.assignedTeam.trim();
    if (input.assignedEmployeeId && ticket.status === 'open') {
      ticket.status = 'assigned';
    }

    ticket.history.unshift({
      action: 'assigned',
      fromStatus: prevStatus,
      toStatus: ticket.status,
      note: input.note?.trim() ?? '',
      actorUserId: new Types.ObjectId(actor.userId),
      actorAt: new Date(),
    });
    await ticket.save();

    await auditLogRepository.create({
      actorUserId: actor.userId as unknown as never,
      action: 'ticket.assign',
      entityType: 'Ticket',
      entityId: id as unknown as never,
      metadata: { assignedEmployeeId: input.assignedEmployeeId, assignedTeam: input.assignedTeam },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    if (input.assignedEmployeeId) {
      const userMap = await accessService.employeeIdsToUserIds([input.assignedEmployeeId]);
      const targetUserId = userMap.get(input.assignedEmployeeId);
      if (targetUserId) {
        await notificationService.notifyUser({
          recipientUserId: targetUserId,
          title: `Ticket Assigned: ${ticket.ticketId}`,
          message: ticket.subject,
          type: 'system',
          entityType: 'Ticket',
          entityId: id,
          actionUrl: '/tickets',
          actionLabel: 'View Ticket',
        });
      }
    }

    return this.getTicketById(id, actor);
  }

  async escalateTicket(id: string, reason: string, actor: AuthenticatedUser, meta: RequestMeta) {
    const ticket = await Ticket.findById(id);
    if (!ticket) throw new ApiError(404, 'Ticket not found');

    ticket.escalated = true;
    ticket.escalatedAt = new Date();
    ticket.escalationReason = reason.trim();
    ticket.priority = 'critical';
    ticket.history.unshift({
      action: 'escalated',
      toPriority: 'critical',
      note: reason.trim(),
      actorUserId: new Types.ObjectId(actor.userId),
      actorAt: new Date(),
    });
    await ticket.save();

    await auditLogRepository.create({
      actorUserId: actor.userId as unknown as never,
      action: 'ticket.escalate',
      entityType: 'Ticket',
      entityId: id as unknown as never,
      metadata: { reason: reason.trim() },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return this.getTicketById(id, actor);
  }

  async addComment(
    id: string,
    input: { body: string; isInternal: boolean },
    actor: AuthenticatedUser
  ) {
    if (input.isInternal && !accessService.hasPermission(actor, PERMISSIONS.TICKET_INTERNAL_NOTES)) {
      throw new ApiError(403, 'You do not have permission to post internal staff notes');
    }

    const ticket = await Ticket.findById(id);
    if (!ticket) throw new ApiError(404, 'Ticket not found');

    ticket.comments.push({
      body: input.body.trim(),
      isInternal: input.isInternal,
      authorUserId: new Types.ObjectId(actor.userId),
      createdAt: new Date(),
    });
    await ticket.save();

    if (!input.isInternal && String(ticket.raisedByUserId) !== actor.userId) {
      await notificationService.notifyUser({
        recipientUserId: String(ticket.raisedByUserId),
        title: `New Reply on ${ticket.ticketId}`,
        message: input.body.trim().slice(0, 120),
        type: 'system',
        entityType: 'Ticket',
        entityId: id,
        actionUrl: '/tickets',
        actionLabel: 'View Ticket',
      });
    }

    return this.getTicketById(id, actor);
  }
}

export const ticketService = new TicketService();
