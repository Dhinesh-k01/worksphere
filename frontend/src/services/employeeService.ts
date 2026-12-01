import { apiClient } from './api';
import { ApiEnvelope } from './healthService';
import { PaginationMeta } from './roleService';

export type EmploymentStatus = 'active' | 'inactive' | 'on_leave' | 'terminated';

export interface EmployeeDocumentItem {
  _id?: string;
  name: string;
  url: string;
  mimeType: string;
  sizeBytes?: number;
  uploadedAt?: string;
}

export interface EmployeeItem {
  _id: string;
  employeeCode: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  countryCode?: string;
  mobileNumber?: string;
  phoneE164?: string;
  departmentId: { _id: string; name: string; code: string } | null;
  designation: string;
  joiningDate: string;
  employmentStatus: EmploymentStatus;
  userId?: {
    _id: string;
    status?: 'invited' | 'active' | 'disabled';
    isActive?: boolean;
    inviteExpiresAt?: string;
    inviteUsedAt?: string;
  } | null;
  reportingManagerId?: {
    _id: string;
    firstName: string;
    lastName: string;
    employeeCode: string;
  } | null;
  profilePhotoUrl?: string;
  documents?: EmployeeDocumentItem[];
  address?: {
    street?: string;
    city?: string;
    state?: string;
    country?: string;
    postalCode?: string;
  };
  createdAt: string;
}

export interface EmployeePayload {
  employeeCode: string;
  firstName: string;
  lastName: string;
  email: string;
  countryCode: string;
  mobileNumber: string;
  phone?: string;
  departmentId: string;
  designation: string;
  joiningDate: string;
  employmentStatus: EmploymentStatus;
  userId?: {
    _id: string;
    status?: 'invited' | 'active' | 'disabled';
    isActive?: boolean;
    inviteExpiresAt?: string;
    inviteUsedAt?: string;
  } | null;
  reportingManagerId?: string | null;
  profilePhotoUrl?: string;
}

export const employeeService = {
  async list(params: {
    page?: number;
    limit?: number;
    search?: string;
    departmentId?: string;
    designation?: string;
    employmentStatus?: string;
    reportingManagerId?: string;
    joiningDateFrom?: string;
    joiningDateTo?: string;
  }): Promise<{ items: EmployeeItem[]; meta: PaginationMeta }> {
    const res = await apiClient.get<
      ApiEnvelope<EmployeeItem[]> & { meta: PaginationMeta }
    >('/employees', { params });
    return { items: res.data.data, meta: res.data.meta };
  },

  async getById(id: string): Promise<EmployeeItem> {
    const res = await apiClient.get<ApiEnvelope<EmployeeItem>>(`/employees/${id}`);
    return res.data.data;
  },

  async create(payload: EmployeePayload): Promise<EmployeeItem> {
    const res = await apiClient.post<ApiEnvelope<EmployeeItem>>('/employees', payload);
    return res.data.data;
  },

  async update(
    id: string,
    payload: Partial<Omit<EmployeePayload, 'employeeCode'>>
  ): Promise<EmployeeItem> {
    const res = await apiClient.patch<ApiEnvelope<EmployeeItem>>(
      `/employees/${id}`,
      payload
    );
    return res.data.data;
  },

  async deactivate(id: string): Promise<EmployeeItem> {
    const res = await apiClient.patch<ApiEnvelope<EmployeeItem>>(
      `/employees/${id}/deactivate`
    );
    return res.data.data;
  },

  async addDocument(
    id: string,
    doc: { name: string; url: string; mimeType: string }
  ): Promise<EmployeeItem> {
    const res = await apiClient.post<ApiEnvelope<EmployeeItem>>(
      `/employees/${id}/documents`,
      doc
    );
    return res.data.data;
  },

  async removeDocument(id: string, docId: string): Promise<EmployeeItem> {
    const res = await apiClient.delete<ApiEnvelope<EmployeeItem>>(
      `/employees/${id}/documents/${docId}`
    );
    return res.data.data;
  },
};
