import { apiClient } from './api';
import { ApiEnvelope } from './healthService';
import { PaginationMeta } from './roleService';

export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';
export type TaskStatus = 'todo' | 'in_progress' | 'in_review' | 'completed';

export interface TaskItem {
  _id: string;
  title: string;
  description?: string;
  projectId: { _id: string; name: string; code: string; status: string } | null;
  assigneeId?: {
    _id: string;
    firstName: string;
    lastName: string;
    employeeCode: string;
  } | null;
  reporterId?: {
    _id: string;
    firstName: string;
    lastName: string;
    employeeCode: string;
  };
  priority: TaskPriority;
  status: TaskStatus;
  dueDate?: string;
  completedAt?: string;
  estimatedHours?: number;
  tags: string[];
  createdAt: string;
}

export interface TaskDetail extends TaskItem {
  comments: Array<{
    _id: string;
    content: string;
    createdAt: string;
    authorId?: { firstName: string; lastName: string; employeeCode: string };
  }>;
  attachments: Array<{
    _id: string;
    fileName: string;
    fileUrl: string;
    mimeType: string;
    createdAt: string;
  }>;
}

export interface TaskPayload {
  title: string;
  description?: string;
  projectId: string;
  assigneeId?: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  dueDate?: string | null;
  estimatedHours?: number;
}

export const taskService = {
  async list(params: {
    page?: number;
    limit?: number;
    search?: string;
    projectId?: string;
    assigneeId?: string;
    status?: string;
    priority?: string;
    overdue?: 'true' | 'false';
    dueDateFrom?: string;
    dueDateTo?: string;
  }): Promise<{ items: TaskItem[]; meta: PaginationMeta }> {
    const res = await apiClient.get<ApiEnvelope<TaskItem[]> & { meta: PaginationMeta }>(
      '/tasks',
      { params }
    );
    return { items: res.data.data, meta: res.data.meta };
  },

  async getById(id: string): Promise<TaskDetail> {
    const res = await apiClient.get<ApiEnvelope<TaskDetail>>(`/tasks/${id}`);
    return res.data.data;
  },

  async create(payload: TaskPayload): Promise<TaskItem> {
    const res = await apiClient.post<ApiEnvelope<TaskItem>>('/tasks', payload);
    return res.data.data;
  },

  async update(id: string, payload: Partial<TaskPayload>): Promise<TaskItem> {
    const res = await apiClient.patch<ApiEnvelope<TaskItem>>(`/tasks/${id}`, payload);
    return res.data.data;
  },

  async updateStatus(id: string, status: TaskStatus): Promise<TaskItem> {
    const res = await apiClient.patch<ApiEnvelope<TaskItem>>(`/tasks/${id}/status`, {
      status,
    });
    return res.data.data;
  },

  async addComment(id: string, content: string) {
    const res = await apiClient.post(`/tasks/${id}/comments`, { content });
    return res.data.data;
  },
};
