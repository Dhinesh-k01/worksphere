import { apiClient } from './api';
import { ApiEnvelope } from './healthService';
import { PaginationMeta } from './roleService';

export type ClientType =
  | 'enterprise'
  | 'mid_market'
  | 'smb'
  | 'startup'
  | 'government'
  | 'individual'
  | 'other';

export type ClientStatus = 'active' | 'inactive' | 'onboarding' | 'archived';
export type ClientCommunicationType = 'note' | 'call' | 'email' | 'meeting';

export interface ClientAddress {
  line1?: string;
  line2?: string;
  city?: string;
  state?: string;
  country?: string;
  postalCode?: string;
}

export interface ClientAlternateContact {
  name?: string;
  email?: string;
  phoneCountryCode?: string;
  phoneNumber?: string;
  phoneE164?: string;
}

export interface ClientTaxInfo {
  gstNumber?: string;
  panNumber?: string;
  taxId?: string;
}

export interface ClientDocument {
  _id?: string;
  name: string;
  url: string;
  mimeType: string;
  sizeBytes?: number;
  uploadedBy?: { _id: string; firstName: string; lastName: string; email: string } | string;
  uploadedAt: string;
}

export interface ClientCommunicationEntry {
  _id?: string;
  type: ClientCommunicationType;
  summary: string;
  details?: string;
  createdBy?: { _id: string; firstName: string; lastName: string; email: string } | string;
  createdAt: string;
}

export interface ClientAccountManager {
  _id: string;
  firstName: string;
  lastName: string;
  employeeCode: string;
  email: string;
  designation: string;
}

export interface ClientItem {
  _id: string;
  clientId: string;
  companyName: string;
  clientType: ClientType;
  primaryContactPerson: string;
  contactEmail: string;
  phoneCountryCode: string;
  phoneNumber: string;
  phoneE164: string;
  alternateContact?: ClientAlternateContact;
  billingAddress?: ClientAddress;
  registeredAddress?: ClientAddress;
  taxInfo?: ClientTaxInfo;
  website?: string;
  industry?: string;
  accountManagerId?: ClientAccountManager | null;
  status: ClientStatus;
  isActive: boolean;
  notes?: string;
  documents: ClientDocument[];
  communicationHistory: ClientCommunicationEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface ClientProjectSummary {
  _id: string;
  name: string;
  code: string;
  status: string;
  priority: string;
  progress: number;
  completedTaskCount: number;
  totalTaskCount: number;
  startDate: string;
  endDate?: string;
  managerId?: { firstName: string; lastName: string; employeeCode: string } | null;
}

export interface ClientAuditEntry {
  _id: string;
  action: string;
  actorUserId?: { firstName: string; lastName: string; email: string } | null;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface ClientPayload {
  clientId?: string;
  companyName: string;
  clientType?: ClientType;
  primaryContactPerson: string;
  contactEmail: string;
  phoneCountryCode?: string;
  phoneNumber: string;
  alternateContact?: ClientAlternateContact;
  billingAddress?: ClientAddress;
  registeredAddress?: ClientAddress;
  taxInfo?: ClientTaxInfo;
  website?: string;
  industry?: string;
  accountManagerId?: string | null;
  status?: ClientStatus;
  notes?: string;
}

export const clientService = {
  async list(params: {
    page?: number;
    limit?: number;
    search?: string;
    status?: string;
    clientType?: string;
    industry?: string;
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
  }): Promise<{ items: ClientItem[]; meta: PaginationMeta }> {
    const res = await apiClient.get<ApiEnvelope<ClientItem[]> & { meta: PaginationMeta }>('/clients', {
      params,
    });
    return { items: res.data.data, meta: res.data.meta };
  },

  async exportCsv(params: {
    search?: string;
    status?: string;
    clientType?: string;
    industry?: string;
  }): Promise<Blob> {
    const res = await apiClient.get('/clients/export', {
      params,
      responseType: 'blob',
    });
    return res.data as Blob;
  },

  async getById(id: string): Promise<ClientItem> {
    const res = await apiClient.get<ApiEnvelope<ClientItem>>(`/clients/${id}`);
    return res.data.data;
  },

  async create(payload: ClientPayload): Promise<ClientItem> {
    const res = await apiClient.post<ApiEnvelope<ClientItem>>('/clients', payload);
    return res.data.data;
  },

  async update(id: string, payload: Partial<ClientPayload>): Promise<ClientItem> {
    const res = await apiClient.patch<ApiEnvelope<ClientItem>>(`/clients/${id}`, payload);
    return res.data.data;
  },

  async updateStatus(id: string, status: ClientStatus): Promise<ClientItem> {
    const res = await apiClient.patch<ApiEnvelope<ClientItem>>(`/clients/${id}/status`, { status });
    return res.data.data;
  },

  async addNote(
    id: string,
    payload: { type: ClientCommunicationType; summary: string; details?: string }
  ): Promise<ClientItem> {
    const res = await apiClient.post<ApiEnvelope<ClientItem>>(`/clients/${id}/notes`, payload);
    return res.data.data;
  },

  async addDocument(
    id: string,
    payload: { name: string; url: string; mimeType?: string; sizeBytes?: number }
  ): Promise<ClientItem> {
    const res = await apiClient.post<ApiEnvelope<ClientItem>>(`/clients/${id}/documents`, payload);
    return res.data.data;
  },

  async getProjects(id: string): Promise<ClientProjectSummary[]> {
    const res = await apiClient.get<ApiEnvelope<ClientProjectSummary[]>>(`/clients/${id}/projects`);
    return res.data.data;
  },

  async getHistory(id: string): Promise<ClientAuditEntry[]> {
    const res = await apiClient.get<ApiEnvelope<ClientAuditEntry[]>>(`/clients/${id}/history`);
    return res.data.data;
  },
};
