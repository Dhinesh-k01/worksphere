import { apiClient } from './api';
import { ApiEnvelope } from './healthService';
import { PaginationMeta } from './roleService';

export type TicketCategory =
  | 'bug'
  | 'feature'
  | 'support'
  | 'access'
  | 'billing'
  | 'infrastructure'
  | 'other';

export type TicketPriority = 'low' | 'medium' | 'high' | 'critical';

export type TicketStatus =
  | 'open'
  | 'assigned'
  | 'in_progress'
  | 'waiting_for_response'
  | 'on_hold'
  | 'resolved'
  | 'closed'
  | 'reopened';

export type TicketView = 'my' | 'assigned' | 'project' | 'client' | 'overdue' | 'resolved' | 'all';

export interface TicketCommentItem {
  _id?: string;
  body: string;
  isInternal: boolean;
  authorUserId?: { _id: string; firstName: string; lastName: string; email: string };
  createdAt: string;
}

export interface TicketHistoryItem {
  _id?: string;
  action: string;
  fromStatus?: string;
  toStatus?: string;
  fromPriority?: string;
  toPriority?: string;
  note?: string;
  actorUserId?: { firstName: string; lastName: string; email: string };
  actorAt: string;
}

export interface TicketItem {
  _id: string;
  ticketId: string;
  subject: string;
  description: string;
  category: TicketCategory;
  projectId?: { _id: string; name: string; code: string } | null;
  clientId?: { _id: string; clientId: string; companyName: string } | null;
  raisedByUserId?: { _id: string; firstName: string; lastName: string; email: string };
  assignedEmployeeId?: {
    _id: string;
    firstName: string;
    lastName: string;
    employeeCode: string;
  } | null;
  assignedTeam?: string;
  priority: TicketPriority;
  status: TicketStatus;
  dueDate?: string | null;
  slaMinutes: number;
  slaDueAt?: string | null;
  escalated: boolean;
  escalationReason?: string;
  resolutionDetails?: string;
  reopenCount: number;
  comments: TicketCommentItem[];
  history: TicketHistoryItem[];
  createdAt: string;
  updatedAt: string;
}

export const ticketService = {
  async list(params: {
    page?: number;
    limit?: number;
    view?: TicketView;
    status?: string;
    priority?: string;
    category?: string;
    projectId?: string;
    clientId?: string;
    search?: string;
  }): Promise<{ items: TicketItem[]; meta: PaginationMeta }> {
    const res = await apiClient.get<ApiEnvelope<TicketItem[]> & { meta: PaginationMeta }>(
      '/tickets',
      { params }
    );
    return { items: res.data.data, meta: res.data.meta };
  },

  async getById(id: string): Promise<TicketItem> {
    const res = await apiClient.get<ApiEnvelope<TicketItem>>(`/tickets/${id}`);
    return res.data.data;
  },

  async create(payload: {
    subject: string;
    description: string;
    category?: TicketCategory;
    priority?: TicketPriority;
    projectId?: string | null;
    clientId?: string | null;
    dueDate?: string | null;
    assignedEmployeeId?: string | null;
  }): Promise<TicketItem> {
    const res = await apiClient.post<ApiEnvelope<TicketItem>>('/tickets', payload);
    return res.data.data;
  },

  async update(
    id: string,
    payload: {
      priority?: TicketPriority;
      status?: TicketStatus;
      resolutionDetails?: string;
      note?: string;
    }
  ): Promise<TicketItem> {
    const res = await apiClient.patch<ApiEnvelope<TicketItem>>(`/tickets/${id}`, payload);
    return res.data.data;
  },

  async assign(
    id: string,
    payload: { assignedEmployeeId: string | null; assignedTeam?: string; note?: string }
  ): Promise<TicketItem> {
    const res = await apiClient.patch<ApiEnvelope<TicketItem>>(`/tickets/${id}/assign`, payload);
    return res.data.data;
  },

  async escalate(id: string, reason: string): Promise<TicketItem> {
    const res = await apiClient.post<ApiEnvelope<TicketItem>>(`/tickets/${id}/escalate`, {
      reason,
    });
    return res.data.data;
  },

  async addComment(
    id: string,
    payload: { body: string; isInternal: boolean }
  ): Promise<TicketItem> {
    const res = await apiClient.post<ApiEnvelope<TicketItem>>(`/tickets/${id}/comments`, payload);
    return res.data.data;
  },
};
