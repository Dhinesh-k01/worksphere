import { apiClient } from './api';
import { ApiEnvelope } from './healthService';

export interface SystemEnums {
  employmentStatus: string[];
  projectPriority: string[];
  projectStatus: string[];
  taskPriority: string[];
  taskStatus: string[];
  attendanceStatus: string[];
  leaveRequestStatus: string[];
}

export interface LeaveTypeItem {
  _id: string;
  name: string;
  code: string;
  description?: string;
  defaultDaysPerYear: number;
  isPaid: boolean;
  carryForwardLimit: number;
  /** 'hours' for Permission-style leave; absent means days. */
  unit?: 'days' | 'hours';
}

export const metaService = {
  async getEnums(): Promise<SystemEnums> {
    const res = await apiClient.get<ApiEnvelope<SystemEnums>>('/meta/enums');
    return res.data.data;
  },

  async getLeaveTypes(): Promise<LeaveTypeItem[]> {
    const res = await apiClient.get<ApiEnvelope<LeaveTypeItem[]>>('/meta/leave-types');
    return res.data.data;
  },
};
