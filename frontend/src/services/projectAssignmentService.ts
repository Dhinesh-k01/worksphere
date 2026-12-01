import { apiClient } from './api';
import { ApiEnvelope } from './healthService';
import { PaginationMeta } from './roleService';

export type ProjectAssignmentStatus = 'planned' | 'active' | 'paused' | 'completed' | 'cancelled';
export type UtilizationStatus = 'over_allocated' | 'optimal' | 'under_utilized' | 'unallocated';

export interface AssignmentHistoryEntry {
  _id?: string;
  action: 'created' | 'updated' | 'status_changed' | 'ended';
  previousAllocation?: number;
  newAllocation?: number;
  previousStatus?: string;
  newStatus?: string;
  note?: string;
  changedBy?: { _id: string; firstName: string; lastName: string; email: string } | string;
  changedAt: string;
}

export interface ProjectAssignmentItem {
  _id: string;
  projectId: {
    _id: string;
    name: string;
    code: string;
    status: string;
    priority: string;
  };
  employeeId: {
    _id: string;
    firstName: string;
    lastName: string;
    employeeCode: string;
    email: string;
    designation?: string;
  };
  assignedRole: string;
  startDate: string;
  expectedEndDate?: string;
  actualEndDate?: string;
  allocationPercentage: number;
  estimatedWorkingHours?: number;
  responsibilities?: string;
  status: ProjectAssignmentStatus;
  assignedBy?: { _id: string; firstName: string; lastName: string; email: string };
  history: AssignmentHistoryEntry[];
  createdAt: string;
}

export interface EmployeeCapacitySummary {
  employeeId: string;
  totalAllocationPercentage: number;
  availableCapacityPercentage: number;
  weeklyCapacityHours: number;
  assignedWeeklyHours: number;
  utilizationStatus: UtilizationStatus;
  activeAssignmentsCount: number;
}

export interface ResourceCapacityOverview {
  weeklyCapacityHours: number;
  summary: {
    totalEmployees: number;
    overAllocated: number;
    optimal: number;
    underUtilized: number;
    unallocated: number;
  };
  employees: Array<{
    employee: {
      _id: string;
      firstName: string;
      lastName: string;
      employeeCode: string;
      designation?: string;
      departmentId?: { _id: string; name: string; code: string } | null;
    };
    totalAllocationPercentage: number;
    availableCapacityPercentage: number;
    weeklyCapacityHours: number;
    assignedWeeklyHours: number;
    estimatedHoursTotal: number;
    utilizationStatus: UtilizationStatus;
    activeProjects: Array<{
      assignmentId: string;
      project: { _id: string; name: string; code: string; status: string };
      assignedRole: string;
      allocationPercentage: number;
      expectedEndDate?: string;
    }>;
  }>;
}

export const projectAssignmentService = {
  async list(params: {
    page?: number;
    limit?: number;
    search?: string;
    projectId?: string;
    employeeId?: string;
    status?: string;
    upcomingDeadlineDays?: number;
  }): Promise<{ items: ProjectAssignmentItem[]; meta: PaginationMeta }> {
    const res = await apiClient.get<
      ApiEnvelope<ProjectAssignmentItem[]> & { meta: PaginationMeta }
    >('/project-assignments', { params });
    return { items: res.data.data, meta: res.data.meta };
  },

  async getById(id: string): Promise<ProjectAssignmentItem> {
    const res = await apiClient.get<ApiEnvelope<ProjectAssignmentItem>>(
      `/project-assignments/${id}`
    );
    return res.data.data;
  },

  async getCapacityOverview(params?: {
    departmentId?: string;
    utilizationStatus?: string;
    search?: string;
  }): Promise<ResourceCapacityOverview> {
    const res = await apiClient.get<ApiEnvelope<ResourceCapacityOverview>>(
      '/project-assignments/capacity',
      { params }
    );
    return res.data.data;
  },

  async getEmployeeCapacity(employeeId: string): Promise<EmployeeCapacitySummary> {
    const res = await apiClient.get<ApiEnvelope<EmployeeCapacitySummary>>(
      `/project-assignments/employee/${employeeId}/capacity`
    );
    return res.data.data;
  },

  async create(payload: {
    projectId: string;
    employeeId: string;
    assignedRole: string;
    startDate: string;
    expectedEndDate?: string | null;
    allocationPercentage: number;
    estimatedWorkingHours?: number;
    responsibilities?: string;
    status?: ProjectAssignmentStatus;
    allowOverAllocation?: boolean;
  }): Promise<{ assignment: ProjectAssignmentItem; overAllocationWarning: string | null }> {
    const res = await apiClient.post<
      ApiEnvelope<{ assignment: ProjectAssignmentItem; overAllocationWarning: string | null }>
    >('/project-assignments', payload);
    return res.data.data;
  },

  async update(
    id: string,
    payload: {
      assignedRole?: string;
      startDate?: string;
      expectedEndDate?: string | null;
      allocationPercentage?: number;
      estimatedWorkingHours?: number;
      responsibilities?: string;
      status?: ProjectAssignmentStatus;
      note?: string;
      allowOverAllocation?: boolean;
    }
  ): Promise<{ assignment: ProjectAssignmentItem; overAllocationWarning: string | null }> {
    const res = await apiClient.patch<
      ApiEnvelope<{ assignment: ProjectAssignmentItem; overAllocationWarning: string | null }>
    >(`/project-assignments/${id}`, payload);
    return res.data.data;
  },
};
