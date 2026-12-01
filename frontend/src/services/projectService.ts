import { apiClient } from './api';
import { ApiEnvelope } from './healthService';
import { PaginationMeta } from './roleService';

export type ProjectPriority = 'low' | 'medium' | 'high' | 'critical';
export type ProjectStatus =
  | 'planning'
  | 'not_started'
  | 'active'
  | 'on_hold'
  | 'completed'
  | 'cancelled';

export type MilestoneStatus = 'pending' | 'in_progress' | 'completed' | 'delayed';

export interface ProjectClientRef {
  _id: string;
  clientId: string;
  companyName: string;
  status?: string;
}

export interface ProjectMilestoneItem {
  _id: string;
  projectId: string;
  title: string;
  description?: string;
  dueDate: string;
  completedAt?: string;
  status: MilestoneStatus;
  order: number;
  clientVisible: boolean;
}

export interface ProjectAnalyticsSummary {
  projectId: string;
  progress: number;
  completedTaskCount: number;
  totalTaskCount: number;
  estimatedHours: number;
  overdueTaskCount: number;
  taskBreakdown: Record<string, number>;
  milestoneSummary: {
    total: number;
    completed: number;
    delayed: number;
  };
}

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
  clientId?: ProjectClientRef | null;
  managerId: ProjectPerson;
  teamLeaderId?: ProjectPerson | null;
  memberIds: ProjectPerson[];
  departmentId?: { _id: string; name: string; code: string } | null;
  startDate: string;
  endDate?: string;
  actualCompletionDate?: string;
  budget?: number;
  estimatedHours?: number;
  technologyCategory?: string;
  repositoryUrl?: string;
  excludeCancelledInProgress?: boolean;
  autoCompleteOn100?: boolean;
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
  clientId?: string | null;
  managerId: string;
  teamLeaderId?: string | null;
  memberIds: string[];
  departmentId?: string | null;
  startDate: string;
  endDate?: string | null;
  budget?: number;
  estimatedHours?: number;
  technologyCategory?: string;
  repositoryUrl?: string;
  excludeCancelledInProgress?: boolean;
  autoCompleteOn100?: boolean;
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
    delayed?: string;
    priority?: string;
    managerId?: string;
    clientId?: string;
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

  async listMilestones(projectId: string): Promise<ProjectMilestoneItem[]> {
    const res = await apiClient.get<ApiEnvelope<ProjectMilestoneItem[]>>(
      `/projects/${projectId}/milestones`
    );
    return res.data.data;
  },

  async createMilestone(
    projectId: string,
    payload: {
      title: string;
      description?: string;
      dueDate: string;
      status?: MilestoneStatus;
      order?: number;
      clientVisible?: boolean;
    }
  ): Promise<ProjectMilestoneItem> {
    const res = await apiClient.post<ApiEnvelope<ProjectMilestoneItem>>(
      `/projects/${projectId}/milestones`,
      payload
    );
    return res.data.data;
  },

  async updateMilestone(
    projectId: string,
    milestoneId: string,
    payload: Partial<{
      title: string;
      description: string;
      dueDate: string;
      status: MilestoneStatus;
      order: number;
      clientVisible: boolean;
    }>
  ): Promise<ProjectMilestoneItem> {
    const res = await apiClient.patch<ApiEnvelope<ProjectMilestoneItem>>(
      `/projects/${projectId}/milestones/${milestoneId}`,
      payload
    );
    return res.data.data;
  },

  async deleteMilestone(projectId: string, milestoneId: string): Promise<void> {
    await apiClient.delete(`/projects/${projectId}/milestones/${milestoneId}`);
  },

  async getAnalytics(projectId: string): Promise<ProjectAnalyticsSummary> {
    const res = await apiClient.get<ApiEnvelope<ProjectAnalyticsSummary>>(
      `/projects/${projectId}/analytics`
    );
    return res.data.data;
  },
};
