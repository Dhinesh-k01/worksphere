import { apiClient } from './api';
import { EodWorkUpdate } from './attendanceLeaveService';
import { ApiEnvelope } from './healthService';
import { PaginationMeta } from './roleService';

export type EodStatus = 'queued' | 'processing' | 'delivered' | 'partially_delivered' | 'failed';
export type DeliveryStatus = 'pending' | 'sent' | 'failed' | 'not_configured' | 'skipped';

export interface EodTaskRef {
  taskId: string;
  title: string;
  projectId?: string;
  projectName?: string;
  status: string;
  priority?: string;
  dueDate?: string;
}

export interface EodStatusChange {
  taskId: string;
  taskTitle: string;
  previousStatus: string | null;
  newStatus: string;
  reason: string;
  changedAt: string;
  changedByName?: string;
}

export interface EodTaskActivity {
  totalAssigned: number;
  assignedToday: EodTaskRef[];
  completedToday: EodTaskRef[];
  inProgress: EodTaskRef[];
  pending: EodTaskRef[];
  movedToReview: EodTaskRef[];
  overdue: EodTaskRef[];
  statusChanges: EodStatusChange[];
}

export interface EodProjectSummary {
  projectId: string;
  projectName: string;
  projectCode?: string;
  assigned: number;
  completedToday: number;
  inProgress: number;
  inReview: number;
  pending: number;
  overdue: number;
  statusChanges: number;
}

export interface EodRecipient {
  userId?: string;
  name: string;
  roles: string[];
  inAppStatus: DeliveryStatus;
  emailStatus: DeliveryStatus;
  deliveredAt?: string;
}

export interface EodReportListItem {
  _id: string;
  employeeId: string;
  dateKey: string;
  source: 'checkout' | 'scheduled';
  status: EodStatus;
  submittedAt?: string;
  generatedAt?: string;
  deliveredAt?: string;
  createdAt: string;
  attempts: number;
  lastError?: string;
  hasWorkUpdate: boolean;
  employeeSnapshot?: { name: string; employeeCode: string; department?: string; designation?: string };
  attendanceSnapshot?: { checkInAt?: string; checkOutAt?: string; workingMinutes: number; checkedOut: boolean };
  projects: Array<{ _id: string; name: string; code: string }>;
  recipients: EodRecipient[];
  counts: { completedToday: number; inProgress: number; overdue: number; statusChanges: number };
}

export interface EodReportDetail extends Omit<EodReportListItem, 'projects' | 'counts' | 'hasWorkUpdate'> {
  workUpdate?: EodWorkUpdate;
  employeeSnapshot?: {
    name: string;
    employeeCode: string;
    department?: string;
    designation?: string;
    reportingManager?: string;
  };
  taskActivity?: EodTaskActivity;
  projectSummaries: EodProjectSummary[];
  projectIds: Array<{ _id: string; name: string; code: string }>;
}

export interface EodPreview {
  dateKey: string;
  taskActivity: EodTaskActivity;
  projectSummaries: EodProjectSummary[];
  projects: Array<{ _id: string; name: string; code: string }>;
  existingReport: { _id: string; status: EodStatus; source: string } | null;
}

export const eodService = {
  async list(params: {
    page?: number;
    limit?: number;
    search?: string;
    scope?: 'mine' | 'team';
    dateFrom?: string;
    dateTo?: string;
    status?: string;
    projectId?: string;
  }): Promise<{ items: EodReportListItem[]; meta: PaginationMeta }> {
    const res = await apiClient.get<ApiEnvelope<EodReportListItem[]> & { meta: PaginationMeta }>(
      '/eod/reports',
      { params }
    );
    return { items: res.data.data, meta: res.data.meta };
  },

  async getById(id: string): Promise<EodReportDetail> {
    const res = await apiClient.get<ApiEnvelope<EodReportDetail>>(`/eod/reports/${id}`);
    return res.data.data;
  },

  async preview(): Promise<EodPreview> {
    const res = await apiClient.get<ApiEnvelope<EodPreview>>('/eod/preview');
    return res.data.data;
  },

  async retry(id: string): Promise<void> {
    await apiClient.post(`/eod/reports/${id}/retry`);
  },
};

export const EOD_ROLE_LABELS: Record<string, string> = {
  project_manager: 'Project Manager',
  team_leader: 'Team Leader',
  reporting_manager: 'Reporting Manager',
  director: 'Director',
  managing_director: 'Managing Director',
  leadership: 'Leadership',
};
