import { apiClient } from './api';
import { ApiEnvelope } from './healthService';

export interface AnalyticsOverview {
  employeeByStatus: Array<{ status: string; count: number }>;
  departmentStats: Array<{
    name: string;
    code: string;
    isActive: boolean;
    headcount: number;
    activeHeadcount: number;
  }>;
  attendanceTrends: Array<{
    month: string;
    totalRecords: number;
    present: number;
    late: number;
    avgWorkingHours: number;
  }>;
  leaveTrends: Array<{
    leaveType: string;
    status: string;
    requests: number;
    totalDays: number;
  }>;
  projectStats: Array<{
    status: string;
    count: number;
    avgProgress: number;
  }>;
  taskStats: Array<{ status: string; count: number }>;
}

export interface EnterpriseAnalytics {
  timeAndResources: {
    totalHours: number;
    billableHours: number;
    nonBillableHours: number;
    billableRatioPct: number;
    entryCount: number;
    activeAssignments: number;
    avgAllocationPct: number;
    projectHours: Array<{
      projectName: string;
      totalHours: number;
      billableHours: number;
    }>;
    timesheetStats: Array<{
      status: string;
      count: number;
      totalHours: number;
    }>;
  };
  ticketing: {
    totalTickets: number;
    openTickets: number;
    breachedTickets: number;
    slaComplianceRate: number;
    byStatus: Array<{ status: string; count: number }>;
    byPriority: Array<{ priority: string; count: number }>;
  };
  finance: {
    byStatus: Array<{ status: string; amount: number; count: number }>;
    byCategory: Array<{ category: string; amount: number; count: number }>;
  };
  clientsAndMeetings: {
    activeClients: number;
    onboardingClients: number;
    sharedClientDocs: number;
    meetingsByStatus: Array<{ status: string; count: number }>;
  };
}

export type ReportExportType =
  | 'employees'
  | 'attendance'
  | 'leave'
  | 'projects'
  | 'tasks'
  | 'departments'
  | 'time_entries'
  | 'tickets'
  | 'reimbursements';

export const reportService = {
  async getOverview(params: {
    year?: number;
    month?: number;
    startDate?: string;
    endDate?: string;
  }): Promise<AnalyticsOverview> {
    const res = await apiClient.get<ApiEnvelope<AnalyticsOverview>>(
      '/reports/overview',
      { params }
    );
    return res.data.data;
  },

  async getEnterpriseAnalytics(params: {
    year?: number;
    month?: number;
    startDate?: string;
    endDate?: string;
  }): Promise<EnterpriseAnalytics> {
    const res = await apiClient.get<ApiEnvelope<EnterpriseAnalytics>>(
      '/reports/enterprise',
      { params }
    );
    return res.data.data;
  },

  async downloadCsv(
    type: ReportExportType,
    params: { year?: number; month?: number; startDate?: string; endDate?: string }
  ): Promise<void> {
    const res = await apiClient.get('/reports/export', {
      params: { type, ...params },
      responseType: 'blob',
    });
    const url = window.URL.createObjectURL(new Blob([res.data]));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `worksphere-${type}-report.csv`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },
};
