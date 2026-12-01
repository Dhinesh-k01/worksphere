import { apiClient } from './api';
import { ApiEnvelope } from './healthService';
import { PaginationMeta } from './roleService';

export type MeetingType =
  | 'standup'
  | 'sprint_planning'
  | 'client_review'
  | 'one_on_one'
  | 'all_hands'
  | 'retrospective'
  | 'other';

export type MeetingStatus =
  | 'scheduled'
  | 'in_progress'
  | 'completed'
  | 'cancelled'
  | 'rescheduled';

export interface MeetingActionItem {
  _id: string;
  title: string;
  assigneeEmployeeId?: { _id: string; firstName: string; lastName: string } | null;
  dueDate?: string | null;
  status: 'pending' | 'in_progress' | 'completed';
}

export interface MeetingItem {
  _id: string;
  title: string;
  description?: string;
  meetingType: MeetingType;
  projectId?: { _id: string; name: string; code: string } | null;
  clientId?: { _id: string; clientId: string; companyName: string } | null;
  organizerUserId?: { _id: string; firstName: string; lastName: string; email: string };
  participants: Array<{
    userId: { _id: string; firstName: string; lastName: string; email: string };
    attendanceStatus: 'invited' | 'accepted' | 'attended' | 'absent' | 'declined';
  }>;
  startTime: string;
  endTime: string;
  locationOrLink?: string;
  agenda?: string;
  notes?: string;
  actionItems: MeetingActionItem[];
  history?: Array<{
    _id?: string;
    action: string;
    note?: string;
    actorUserId?: { _id: string; firstName: string; lastName: string; email?: string } | null;
    actorAt: string;
  }>;
  followUpDate?: string | null;
  status: MeetingStatus;
  cancellationReason?: string;
  createdAt: string;
}

export interface OrganizationalEventItem {
  _id: string;
  eventId: string;
  eventType: string;
  actorUserId?: { firstName: string; lastName: string; email: string };
  relatedEmployeeId?: { firstName: string; lastName: string; employeeCode: string } | null;
  relatedProjectId?: { name: string; code: string } | null;
  departmentId?: { name: string; code: string } | null;
  entityType?: string;
  description: string;
  visibility: string;
  occurredAt: string;
}

export const meetingService = {
  async list(params: {
    page?: number;
    limit?: number;
    status?: string;
    meetingType?: string;
    projectId?: string;
    search?: string;
  }): Promise<{ items: MeetingItem[]; meta: PaginationMeta }> {
    const res = await apiClient.get<ApiEnvelope<MeetingItem[]> & { meta: PaginationMeta }>(
      '/meetings',
      { params }
    );
    return { items: res.data.data, meta: res.data.meta };
  },

  async getById(id: string): Promise<MeetingItem> {
    const res = await apiClient.get<ApiEnvelope<MeetingItem>>(`/meetings/${id}`);
    return res.data.data;
  },

  async create(payload: {
    title: string;
    description?: string;
    meetingType?: MeetingType;
    projectId?: string | null;
    clientId?: string | null;
    participantUserIds?: string[];
    startTime: string;
    endTime: string;
    locationOrLink?: string;
    agenda?: string;
  }): Promise<MeetingItem> {
    const res = await apiClient.post<ApiEnvelope<MeetingItem>>('/meetings', payload);
    return res.data.data;
  },

  async update(
    id: string,
    payload: {
      title?: string;
      meetingType?: MeetingType;
      locationOrLink?: string;
      agenda?: string;
      notes?: string;
      status?: MeetingStatus;
      cancellationReason?: string;
      participantUserIds?: string[];
      startTime?: string;
      endTime?: string;
    }
  ): Promise<MeetingItem> {
    const res = await apiClient.patch<ApiEnvelope<MeetingItem>>(`/meetings/${id}`, payload);
    return res.data.data;
  },

  async addActionItem(
    id: string,
    payload: { title: string; assigneeEmployeeId?: string | null; dueDate?: string | null }
  ): Promise<MeetingItem> {
    const res = await apiClient.post<ApiEnvelope<MeetingItem>>(
      `/meetings/${id}/action-items`,
      payload
    );
    return res.data.data;
  },

  async updateActionItem(
    id: string,
    itemId: string,
    payload:
      | 'pending'
      | 'in_progress'
      | 'completed'
      | { title?: string; status?: 'pending' | 'in_progress' | 'completed' }
  ): Promise<MeetingItem> {
    const body = typeof payload === 'string' ? { status: payload } : payload;
    const res = await apiClient.patch<ApiEnvelope<MeetingItem>>(
      `/meetings/${id}/action-items/${itemId}`,
      body
    );
    return res.data.data;
  },
};

export const eventsService = {
  async list(params: {
    page?: number;
    limit?: number;
    eventType?: string;
    projectId?: string;
    departmentId?: string;
    search?: string;
  }): Promise<{ items: OrganizationalEventItem[]; meta: PaginationMeta }> {
    const res = await apiClient.get<
      ApiEnvelope<OrganizationalEventItem[]> & { meta: PaginationMeta }
    >('/events-recorder', { params });
    return { items: res.data.data, meta: res.data.meta };
  },
};
