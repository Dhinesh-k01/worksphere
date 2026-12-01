import { Request, Response } from 'express';
import { TicketCategory, TicketPriority, TicketStatus } from '../models/Ticket.model.js';
import { ticketService } from '../services/ticket.service.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { parsePaginationQuery } from '../utils/pagination.js';

const getMeta = (req: Request) => ({
  ipAddress: req.ip,
  userAgent: req.get('user-agent'),
});

export const listTickets = asyncHandler(async (req: Request, res: Response) => {
  const pagination = parsePaginationQuery(
    req.query as Record<string, unknown>,
    ['ticketId', 'priority', 'status', 'slaDueAt', 'dueDate', 'createdAt'],
    'createdAt'
  );
  const q = req.query as Record<string, string | undefined>;
  const result = await ticketService.listTickets(req.user!, pagination, {
    view: (q.view as 'my' | 'assigned' | 'project' | 'client' | 'overdue' | 'resolved' | 'all') ?? 'my',
    status: q.status as TicketStatus | undefined,
    priority: q.priority as TicketPriority | undefined,
    category: q.category as TicketCategory | undefined,
    projectId: q.projectId,
    clientId: q.clientId,
  });
  res.status(200).json(ApiResponse.paginated(result, 'Tickets fetched'));
});

export const getTicketById = asyncHandler(async (req: Request, res: Response) => {
  const ticket = await ticketService.getTicketById(req.params.id as string, req.user!);
  res.status(200).json(ApiResponse.success(ticket, 'Ticket details fetched'));
});

export const createTicket = asyncHandler(async (req: Request, res: Response) => {
  const ticket = await ticketService.createTicket(req.body, req.user!, getMeta(req));
  res.status(201).json(ApiResponse.success(ticket, 'Ticket created successfully'));
});

export const updateTicket = asyncHandler(async (req: Request, res: Response) => {
  const ticket = await ticketService.updateTicket(
    req.params.id as string,
    req.body,
    req.user!,
    getMeta(req)
  );
  res.status(200).json(ApiResponse.success(ticket, 'Ticket updated successfully'));
});

export const assignTicket = asyncHandler(async (req: Request, res: Response) => {
  const ticket = await ticketService.assignTicket(
    req.params.id as string,
    req.body,
    req.user!,
    getMeta(req)
  );
  res.status(200).json(ApiResponse.success(ticket, 'Ticket assigned successfully'));
});

export const escalateTicket = asyncHandler(async (req: Request, res: Response) => {
  const ticket = await ticketService.escalateTicket(
    req.params.id as string,
    req.body.reason,
    req.user!,
    getMeta(req)
  );
  res.status(200).json(ApiResponse.success(ticket, 'Ticket escalated'));
});

export const addTicketComment = asyncHandler(async (req: Request, res: Response) => {
  const ticket = await ticketService.addComment(req.params.id as string, req.body, req.user!);
  res.status(201).json(ApiResponse.success(ticket, 'Comment added'));
});
