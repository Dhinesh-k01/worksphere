import { apiClient } from './api';
import { ApiEnvelope } from './healthService';
import { PaginationMeta } from './roleService';

export interface AttendanceRecord {
  _id: string;
  employeeId?: {
    _id: string;
    firstName: string;
    lastName: string;
    employeeCode: string;
  };
  dateKey: string;
  checkInAt: string;
  checkOutAt?: string;
  workingMinutes: number;
  status: 'present' | 'late' | 'half_day' | 'absent';
  isLate: boolean;
  lateMinutes: number;
  notes?: string;
}

export interface LeaveBalanceItem {
  _id: string;
  year: number;
  allocatedDays: number;
  usedDays: number;
  pendingDays: number;
  leaveTypeId: {
    _id: string;
    name: string;
    code: string;
    isPaid: boolean;
  };
}

export interface LeaveRequestItem {
  _id: string;
  employeeId?: {
    _id: string;
    firstName: string;
    lastName: string;
    employeeCode: string;
  };
  leaveTypeId?: {
    _id: string;
    name: string;
    code: string;
  };
  startDate: string;
  endDate: string;
  totalDays: number;
  reason: string;
  status: 'pending' | 'approved' | 'rejected' | 'cancelled';
  reviewComment?: string;
  createdAt: string;
}

export const attendanceLeaveService = {
  async getTodayAttendance(): Promise<AttendanceRecord | null> {
    const res = await apiClient.get<ApiEnvelope<AttendanceRecord | null>>(
      '/attendance/today'
    );
    return res.data.data;
  },

  async checkIn(notes?: string): Promise<AttendanceRecord> {
    const res = await apiClient.post<ApiEnvelope<AttendanceRecord>>(
      '/attendance/check-in',
      { notes }
    );
    return res.data.data;
  },

  async checkOut(notes?: string): Promise<AttendanceRecord> {
    const res = await apiClient.post<ApiEnvelope<AttendanceRecord>>(
      '/attendance/check-out',
      { notes }
    );
    return res.data.data;
  },

  async listAttendance(params: {
    page?: number;
    limit?: number;
    search?: string;
    employeeId?: string;
    dateFrom?: string;
    dateTo?: string;
    month?: string;
    status?: string;
  }): Promise<{ items: AttendanceRecord[]; meta: PaginationMeta }> {
    const res = await apiClient.get<
      ApiEnvelope<AttendanceRecord[]> & { meta: PaginationMeta }
    >('/attendance', { params });
    return { items: res.data.data, meta: res.data.meta };
  },

  async getLeaveBalances(): Promise<LeaveBalanceItem[]> {
    const res = await apiClient.get<ApiEnvelope<LeaveBalanceItem[]>>('/leave/balances');
    return res.data.data;
  },

  async listLeaveRequests(params: {
    page?: number;
    limit?: number;
    search?: string;
    employeeId?: string;
    leaveTypeId?: string;
    dateFrom?: string;
    dateTo?: string;
    status?: string;
  }): Promise<{ items: LeaveRequestItem[]; meta: PaginationMeta }> {
    const res = await apiClient.get<
      ApiEnvelope<LeaveRequestItem[]> & { meta: PaginationMeta }
    >('/leave/requests', { params });
    return { items: res.data.data, meta: res.data.meta };
  },

  async submitLeave(payload: {
    leaveTypeId: string;
    startDate: string;
    endDate: string;
    reason: string;
  }): Promise<LeaveRequestItem> {
    const res = await apiClient.post<ApiEnvelope<LeaveRequestItem>>(
      '/leave/requests',
      payload
    );
    return res.data.data;
  },

  async approveLeave(id: string, comment?: string): Promise<LeaveRequestItem> {
    const res = await apiClient.patch<ApiEnvelope<LeaveRequestItem>>(
      `/leave/requests/${id}/approve`,
      { comment }
    );
    return res.data.data;
  },

  async rejectLeave(id: string, comment?: string): Promise<LeaveRequestItem> {
    const res = await apiClient.patch<ApiEnvelope<LeaveRequestItem>>(
      `/leave/requests/${id}/reject`,
      { comment }
    );
    return res.data.data;
  },

  async cancelLeave(id: string): Promise<LeaveRequestItem> {
    const res = await apiClient.patch<ApiEnvelope<LeaveRequestItem>>(
      `/leave/requests/${id}/cancel`
    );
    return res.data.data;
  },
};
