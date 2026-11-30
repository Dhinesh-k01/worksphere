import { apiClient } from './api';
import { ApiEnvelope } from './healthService';
import { PaginationMeta } from './roleService';

export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';
export type TaskStatus = 'todo' | 'in_progress' | 'in_review' | 'completed';

export interface TaskPersonRef {
  _id: string;
  firstName: string;
  lastName: string;
  employeeCode: string;
  profilePhotoUrl?: string;
  designation?: string;
}

export interface TaskItem {
  _id: string;
  title: string;
  description?: string;
  projectId: {
    _id: string;
    name: string;
    code: string;
    status: string;
    managerId?: string;
    teamLeaderId?: string;
  } | null;
  assigneeId?: TaskPersonRef | null;
  reporterId?: TaskPersonRef;
  assignedBy?: TaskPersonRef | null;
  taskManagerId?: TaskPersonRef | null;
  collaboratorIds?: TaskPersonRef[];
  priority: TaskPriority;
  status: TaskStatus;
  dueDate?: string;
  completedAt?: string;
  estimatedHours?: number;
  actualHours?: number;
  tags: string[];
  lastStatusReason?: string | null;
  createdAt: string;
}

export interface TaskAssignmentHistoryEntry {
  _id: string;
  taskId: string;
  action: 'assigned' | 'reassigned' | 'unassigned' | 'collaborator_added' | 'collaborator_removed';
  previousAssigneeId?: TaskPersonRef | null;
  newAssigneeId?: TaskPersonRef | null;
  affectedEmployeeId?: TaskPersonRef | null;
  changedByUserId?: { _id: string; firstName: string; lastName: string; email?: string } | null;
  changedByEmployeeId?: TaskPersonRef | null;
  reason?: string;
  changedAt: string;
}

export interface TaskDetail extends TaskItem {
  canEdit?: boolean;
  assignmentHistory?: TaskAssignmentHistoryEntry[];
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

export interface TaskHistoryEntry {
  _id: string;
  taskId: string;
  previousStatus: TaskStatus | null;
  newStatus: TaskStatus;
  reason: string;
  changedAt: string;
  changedByUserId?: { _id: string; firstName: string; lastName: string; email?: string } | null;
  changedByEmployeeId?: {
    _id: string;
    firstName: string;
    lastName: string;
    employeeCode: string;
    profilePhotoUrl?: string;
  } | null;
  additionalMetadata?: { isReopen?: boolean; source?: string };
}

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  todo: 'To Do',
  in_progress: 'In Progress',
  in_review: 'In Review',
  completed: 'Completed',
};

export const STATUS_REASON_MIN = 10;
export const STATUS_REASON_MAX = 500;

export interface TaskPayload {
  title: string;
  description?: string;
  projectId: string;
  assigneeId?: string | null;
  assignedBy?: string | null;
  reporterId?: string;
  collaboratorIds?: string[];
  priority: TaskPriority;
  status: TaskStatus;
  dueDate?: string | null;
  estimatedHours?: number;
  reassignmentReason?: string;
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

  /** Every status change requires a reason and is recorded in task history. */
  async updateStatus(
    id: string,
    payload: { status: TaskStatus; reason: string; expectedStatus?: TaskStatus }
  ): Promise<TaskItem> {
    const res = await apiClient.patch<ApiEnvelope<TaskItem>>(`/tasks/${id}/status`, payload);
    return res.data.data;
  },

  async getHistory(id: string): Promise<TaskHistoryEntry[]> {
    const res = await apiClient.get<ApiEnvelope<TaskHistoryEntry[]>>(`/tasks/${id}/history`);
    return res.data.data;
  },

  async addComment(id: string, content: string) {
    const res = await apiClient.post(`/tasks/${id}/comments`, { content });
    return res.data.data;
  },

  async getAssignmentHistory(id: string): Promise<TaskAssignmentHistoryEntry[]> {
    const res = await apiClient.get<ApiEnvelope<TaskAssignmentHistoryEntry[]>>(
      `/tasks/${id}/assignment-history`
    );
    return res.data.data;
  },

  async addCollaborator(id: string, employeeId: string, reason?: string): Promise<TaskItem> {
    const res = await apiClient.post<ApiEnvelope<TaskItem>>(`/tasks/${id}/collaborators`, {
      employeeId,
      reason,
    });
    return res.data.data;
  },

  async removeCollaborator(id: string, employeeId: string): Promise<TaskItem> {
    const res = await apiClient.delete<ApiEnvelope<TaskItem>>(
      `/tasks/${id}/collaborators/${employeeId}`
    );
    return res.data.data;
  },
};
