import { apiClient } from './api';
import { ApiEnvelope } from './healthService';
import { PaginationMeta } from './roleService';

export interface PortalMilestone {
  _id: string;
  projectId: string;
  title: string;
  description?: string;
  dueDate: string;
  completedAt?: string;
  status: string;
  order: number;
}

export interface PortalProject {
  _id: string;
  name: string;
  code: string;
  status: string;
  priority: string;
  startDate: string;
  endDate?: string;
  progress: number;
  milestones: PortalMilestone[];
}

export interface PortalOverview {
  client: {
    _id: string;
    clientId: string;
    companyName: string;
    status: string;
    primaryContactName?: string;
    primaryContactEmail?: string;
    industry?: string;
  };
  summary: {
    activeProjects: number;
    totalProjects: number;
    sharedDocuments: number;
    openTickets: number;
  };
  projects: PortalProject[];
}

export interface PortalDocument {
  _id: string;
  projectId?: { _id: string; name: string; code: string } | null;
  name: string;
  description?: string;
  fileUrl: string;
  mimeType: string;
  sizeBytes?: number;
  currentVersion: number;
  updatedAt: string;
}

export interface PortalTicketComment {
  _id?: string;
  body: string;
  authorUserId?: { _id?: string; firstName: string; lastName: string };
  createdAt: string;
}

export interface PortalTicket {
  _id: string;
  ticketId: string;
  subject: string;
  description: string;
  category: string;
  priority: string;
  status: string;
  projectId?: { _id: string; name: string; code: string } | null;
  resolutionDetails?: string;
  comments: PortalTicketComment[];
  createdAt: string;
  updatedAt: string;
}

export const clientPortalService = {
  async getOverview(clientId?: string): Promise<PortalOverview> {
    const res = await apiClient.get<ApiEnvelope<PortalOverview>>('/client-portal/overview', {
      params: clientId ? { clientId } : undefined,
    });
    return res.data.data;
  },

  async listDocuments(params: {
    clientId?: string;
    projectId?: string;
    page?: number;
    limit?: number;
  }): Promise<{ items: PortalDocument[]; meta: PaginationMeta }> {
    const cleanParams = Object.fromEntries(
      Object.entries(params).filter(([, v]) => v !== '' && v !== undefined)
    );
    const res = await apiClient.get<ApiEnvelope<PortalDocument[]> & { meta: PaginationMeta }>(
      '/client-portal/documents',
      { params: cleanParams }
    );
    return { items: res.data.data, meta: res.data.meta };
  },

  async getDocumentDownloadUrl(
    id: string,
    clientId?: string
  ): Promise<{ downloadUrl: string; fileName: string }> {
    const res = await apiClient.get<ApiEnvelope<{ downloadUrl: string; fileName: string }>>(
      `/client-portal/documents/${id}/download`,
      { params: clientId ? { clientId } : undefined }
    );
    return res.data.data;
  },

  async listTickets(params: {
    clientId?: string;
    status?: string;
    page?: number;
    limit?: number;
  }): Promise<{ items: PortalTicket[]; meta: PaginationMeta }> {
    const cleanParams = Object.fromEntries(
      Object.entries(params).filter(([, v]) => v !== '' && v !== undefined)
    );
    const res = await apiClient.get<ApiEnvelope<PortalTicket[]> & { meta: PaginationMeta }>(
      '/client-portal/tickets',
      { params: cleanParams }
    );
    return { items: res.data.data, meta: res.data.meta };
  },

  async createTicket(payload: {
    clientId?: string;
    projectId?: string | null;
    category?: string;
    priority?: string;
    subject: string;
    description: string;
  }): Promise<PortalTicket> {
    const res = await apiClient.post<ApiEnvelope<PortalTicket>>('/client-portal/tickets', payload);
    return res.data.data;
  },

  async addTicketComment(
    ticketId: string,
    body: string,
    clientId?: string
  ): Promise<PortalTicket> {
    const res = await apiClient.post<ApiEnvelope<PortalTicket>>(
      `/client-portal/tickets/${ticketId}/comments`,
      { body, clientId }
    );
    return res.data.data;
  },

  async provisionUser(payload: {
    clientId: string;
    email: string;
    firstName: string;
    lastName?: string;
  }) {
    const res = await apiClient.post<ApiEnvelope<{ _id: string; email: string; status?: string }>>(
      '/client-portal/users',
      payload
    );
    return res.data.data;
  },
};
