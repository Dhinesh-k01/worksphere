import { apiClient } from './api';
import { ApiEnvelope } from './healthService';
import { PaginationMeta } from './roleService';

export type ActiveTimerStatus = 'running' | 'paused';
export type TimeEntrySource = 'timer' | 'manual';
export type TimeEntryApprovalStatus = 'pending' | 'approved' | 'rejected';

export interface ActiveTimerItem {
  _id: string;
  projectId: { _id: string; name: string; code: string };
  taskId?: { _id: string; title: string; status: string } | null;
  description: string;
  billable: boolean;
  startedAt: string;
  status: ActiveTimerStatus;
  pausedAt?: string | null;
  accumulatedBreakSeconds: number;
  lastResumedAt: string;
}

export interface TimeEntryItem {
  _id: string;
  employeeId: { _id: string; firstName: string; lastName: string; employeeCode: string };
  projectId: { _id: string; name: string; code: string };
  taskId?: { _id: string; title: string; status: string } | null;
  dateKey: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  breakMinutes: number;
  description: string;
  billable: boolean;
  entrySource: TimeEntrySource;
  approvalStatus: TimeEntryApprovalStatus;
  rejectionReason?: string;
  timesheetId?: string | null;
  createdAt: string;
}

export interface TimeSummary {
  todayMinutes: number;
  weeklyMinutes: number;
  monthlyMinutes: number;
  billableMinutes: number;
  nonBillableMinutes: number;
  byProject: Array<{
    projectId: string;
    name: string;
    code: string;
    minutes: number;
    billableMinutes: number;
  }>;
}

export const formatMinutes = (totalMinutes: number): string => {
  const hrs = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return `${hrs}h ${String(mins).padStart(2, '0')}m`;
};

export const timeTrackingService = {
  async getActiveTimer(): Promise<ActiveTimerItem | null> {
    const res = await apiClient.get<ApiEnvelope<ActiveTimerItem | null>>('/time-tracking/timer');
    return res.data.data;
  },

  async startTimer(payload: {
    projectId: string;
    taskId?: string | null;
    description?: string;
    billable?: boolean;
    clientRequestId?: string;
  }): Promise<ActiveTimerItem> {
    const res = await apiClient.post<ApiEnvelope<ActiveTimerItem>>(
      '/time-tracking/timer/start',
      payload
    );
    return res.data.data;
  },

  async pauseTimer(): Promise<ActiveTimerItem> {
    const res = await apiClient.post<ApiEnvelope<ActiveTimerItem>>('/time-tracking/timer/pause');
    return res.data.data;
  },

  async resumeTimer(): Promise<ActiveTimerItem> {
    const res = await apiClient.post<ApiEnvelope<ActiveTimerItem>>('/time-tracking/timer/resume');
    return res.data.data;
  },

  async stopTimer(payload?: {
    description?: string;
    billable?: boolean;
    clientRequestId?: string;
  }): Promise<TimeEntryItem> {
    const res = await apiClient.post<ApiEnvelope<TimeEntryItem>>(
      '/time-tracking/timer/stop',
      payload ?? {}
    );
    return res.data.data;
  },

  async getSummary(scope: 'mine' | 'team' = 'mine'): Promise<TimeSummary> {
    const res = await apiClient.get<ApiEnvelope<TimeSummary>>('/time-tracking/summary', {
      params: { scope },
    });
    return res.data.data;
  },

  async listEntries(params: {
    page?: number;
    limit?: number;
    scope?: 'mine' | 'team';
    employeeId?: string;
    projectId?: string;
    approvalStatus?: string;
    billable?: 'true' | 'false';
    dateFrom?: string;
    dateTo?: string;
    search?: string;
  }): Promise<{ items: TimeEntryItem[]; meta: PaginationMeta }> {
    const res = await apiClient.get<ApiEnvelope<TimeEntryItem[]> & { meta: PaginationMeta }>(
      '/time-tracking/entries',
      { params }
    );
    return { items: res.data.data, meta: res.data.meta };
  },

  async createManualEntry(payload: {
    projectId: string;
    taskId?: string | null;
    startTime: string;
    endTime: string;
    breakMinutes?: number;
    description: string;
    billable?: boolean;
    clientRequestId?: string;
  }): Promise<TimeEntryItem> {
    const res = await apiClient.post<ApiEnvelope<TimeEntryItem>>('/time-tracking/entries', payload);
    return res.data.data;
  },

  async updateEntry(
    id: string,
    payload: {
      projectId?: string;
      taskId?: string | null;
      startTime?: string;
      endTime?: string;
      breakMinutes?: number;
      description?: string;
      billable?: boolean;
      reason?: string;
    }
  ): Promise<TimeEntryItem> {
    const res = await apiClient.patch<ApiEnvelope<TimeEntryItem>>(
      `/time-tracking/entries/${id}`,
      payload
    );
    return res.data.data;
  },

  async reviewEntry(
    id: string,
    payload: { status: 'approved' | 'rejected'; reason?: string }
  ): Promise<TimeEntryItem> {
    const res = await apiClient.patch<ApiEnvelope<TimeEntryItem>>(
      `/time-tracking/entries/${id}/review`,
      payload
    );
    return res.data.data;
  },
};
