import { apiClient } from './api';
import { ApiEnvelope } from './healthService';
import { PaginationMeta } from './roleService';

export type ProjectPriority = 'low' | 'medium' | 'high' | 'critical';
export type ProjectStatus =
  | 'planning'
  | 'active'
  | 'on_hold'
  | 'completed'
  | 'cancelled';

export interface ProjectPerson {
  _id: string;
  firstName: string;
  lastName: string;
  employeeCode: string;
}

export interface ProjectItem {
  _id: string;
  name: string;
  code: string;
  description?: string;
  managerId: ProjectPerson;
  teamLeaderId?: ProjectPerson | null;
  memberIds: ProjectPerson[];
  departmentId?: { _id: string; name: string; code: string } | null;
  startDate: string;
  endDate?: string;
  budget?: number;
  priority: ProjectPriority;
  status: ProjectStatus;
  progress: number;
  completedTaskCount?: number;
  totalTaskCount?: number;
  attachments?: Array<{
    _id?: string;
    name: string;
    url: string;
    mimeType: string;
  }>;
  createdAt: string;
}

export interface ProjectPayload {
  name: string;
  code: string;
  description?: string;
  managerId: string;
  teamLeaderId?: string | null;
  memberIds: string[];
  departmentId?: string | null;
  startDate: string;
  endDate?: string | null;
  budget?: number;
  priority: ProjectPriority;
  status: ProjectStatus;
  progress: number;
}

export interface EligibleEmployee {
  _id: string;
  firstName: string;
  lastName: string;
  employeeCode: string;
  email: string;
  designation?: string;
  profilePhotoUrl?: string;
  departmentId?: { _id: string; name: string } | null;
}

export const projectService = {
  async list(params: {
    page?: number;
    limit?: number;
    search?: string;
    status?: string;
    priority?: string;
    managerId?: string;
    startDateFrom?: string;
    startDateTo?: string;
    endDateFrom?: string;
    endDateTo?: string;
  }): Promise<{ items: ProjectItem[]; meta: PaginationMeta }> {
    const res = await apiClient.get<
      ApiEnvelope<ProjectItem[]> & { meta: PaginationMeta }
    >('/projects', { params });
    return { items: res.data.data, meta: res.data.meta };
  },

  async getById(id: string): Promise<ProjectItem> {
    const res = await apiClient.get<ApiEnvelope<ProjectItem>>(`/projects/${id}`);
    return res.data.data;
  },

  async create(payload: ProjectPayload): Promise<ProjectItem> {
    const res = await apiClient.post<ApiEnvelope<ProjectItem>>('/projects', payload);
    return res.data.data;
  },

  async update(
    id: string,
    payload: Partial<Omit<ProjectPayload, 'code'>>
  ): Promise<ProjectItem> {
    const res = await apiClient.patch<ApiEnvelope<ProjectItem>>(
      `/projects/${id}`,
      payload
    );
    return res.data.data;
  },

  async listEligibleMembers(projectId: string, search?: string): Promise<EligibleEmployee[]> {
    const res = await apiClient.get<ApiEnvelope<EligibleEmployee[]>>(
      `/projects/${projectId}/eligible-members`,
      { params: search ? { search } : undefined }
    );
    return res.data.data;
  },

  async addMembers(projectId: string, employeeIds: string[]): Promise<ProjectItem> {
    const res = await apiClient.post<ApiEnvelope<ProjectItem>>(`/projects/${projectId}/members`, {
      employeeIds,
    });
    return res.data.data;
  },

  async removeMember(projectId: string, employeeId: string): Promise<ProjectItem> {
    const res = await apiClient.delete<ApiEnvelope<ProjectItem>>(
      `/projects/${projectId}/members/${employeeId}`
    );
    return res.data.data;
  },
};
