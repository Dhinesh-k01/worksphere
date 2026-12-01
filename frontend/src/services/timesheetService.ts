import { apiClient } from './api';
import { ApiEnvelope } from './healthService';
import { PaginationMeta } from './roleService';
import { TimeEntryItem } from './timeTrackingService';

export type TimesheetPeriodType = 'daily' | 'weekly' | 'monthly';
export type TimesheetStatus = 'draft' | 'submitted' | 'approved' | 'rejected' | 'resubmitted';

export interface TimesheetItem {
  _id: string;
  employeeId: { _id: string; firstName: string; lastName: string; employeeCode: string };
  reportingManagerId?: { _id: string; firstName: string; lastName: string } | null;
  periodType: TimesheetPeriodType;
  periodStart: string;
  periodEnd: string;
  timeEntryIds: TimeEntryItem[] | string[];
  totalMinutes: number;
  billableMinutes: number;
  nonBillableMinutes: number;
  projectBreakdown: Array<{
    projectId: string;
    projectName: string;
    projectCode: string;
    minutes: number;
    billableMinutes: number;
  }>;
  status: TimesheetStatus;
  submittedAt?: string;
  reviewedAt?: string;
  rejectionReason?: string;
  notes?: string;
  approvalHistory: Array<{
    _id?: string;
    action: string;
    comment?: string;
    actorUserId?: { firstName: string; lastName: string; email: string };
    actorAt: string;
  }>;
}

export const timesheetService = {
  async list(params: {
    page?: number;
    limit?: number;
    scope?: 'mine' | 'team';
    periodType?: string;
    status?: string;
  }): Promise<{ items: TimesheetItem[]; meta: PaginationMeta }> {
    const res = await apiClient.get<ApiEnvelope<TimesheetItem[]> & { meta: PaginationMeta }>(
      '/timesheets',
      { params }
    );
    return { items: res.data.data, meta: res.data.meta };
  },

  async getById(id: string): Promise<TimesheetItem> {
    const res = await apiClient.get<ApiEnvelope<TimesheetItem>>(`/timesheets/${id}`);
    return res.data.data;
  },

  async generate(payload: {
    periodType: TimesheetPeriodType;
    anchorDateKey?: string;
  }): Promise<TimesheetItem> {
    const res = await apiClient.post<ApiEnvelope<TimesheetItem>>('/timesheets/generate', payload);
    return res.data.data;
  },

  async submit(id: string, notes?: string): Promise<TimesheetItem> {
    const res = await apiClient.post<ApiEnvelope<TimesheetItem>>(`/timesheets/${id}/submit`, {
      notes,
    });
    return res.data.data;
  },

  async review(
    id: string,
    payload: { status: 'approved' | 'rejected'; comment?: string }
  ): Promise<TimesheetItem> {
    const res = await apiClient.patch<ApiEnvelope<TimesheetItem>>(
      `/timesheets/${id}/review`,
      payload
    );
    return res.data.data;
  },

  async reopen(id: string, reason: string): Promise<TimesheetItem> {
    const res = await apiClient.post<ApiEnvelope<TimesheetItem>>(`/timesheets/${id}/reopen`, {
      reason,
    });
    return res.data.data;
  },
};
