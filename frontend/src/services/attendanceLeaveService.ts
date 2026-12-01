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

export type LeaveUnit = 'days' | 'hours';

export interface LeaveBalanceItem {
  _id: string;
  employeeId: string;
  year: number;
  unit: LeaveUnit;
  allocated: number;
  carryForward: number;
  used: number;
  pending: number;
  /** Allocated + Carry Forward - Used (approved). */
  available: number;
  /** Available - Pending: what can still be requested. */
  bookable: number;
  allocatedDays: number;
  usedDays: number;
  pendingDays: number;
  updatedAt?: string;
  leaveTypeId: {
    _id: string;
    name: string;
    code: string;
    isPaid: boolean;
    unit: LeaveUnit;
  };
}

export interface AttendanceSettings {
  checkoutReminderEnabled: boolean;
  checkoutReminderTime: string;
  workingDays: number[];
  eodRequiredOnCheckout: boolean;
  eodAutoGenerate: boolean;
  eodAutoGenerateTime: string;
  timezone: string;
}

export interface EodWorkUpdate {
  workCompleted?: string;
  currentProgress?: string;
  pendingWork?: string;
  blockers?: string;
  additionalComments?: string;
}

export interface CheckoutResult extends AttendanceRecord {
  eodReport?: { _id: string; status: string; source: string; alreadyExisted: boolean };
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
    unit?: LeaveUnit;
  };
  startDate: string;
  endDate: string;
  totalDays: number;
  unit?: LeaveUnit;
  totalHours?: number;
  startTime?: string;
  endTime?: string;
  reason: string;
  status: 'pending' | 'approved' | 'rejected' | 'cancelled';
  reviewComment?: string;
  reviewedAt?: string;
  reviewerId?: { _id: string; firstName: string; lastName: string } | null;
  reviewedByUserId?: { _id: string; firstName: string; lastName: string } | null;
  cancellationReason?: string;
  createdAt: string;
}

export const formatLeaveQuantity = (
  r: Pick<LeaveRequestItem, 'unit' | 'totalDays' | 'totalHours'>
): string =>
  r.unit === 'hours'
    ? `${r.totalHours ?? 0} hr${(r.totalHours ?? 0) === 1 ? '' : 's'}`
    : `${r.totalDays} day${r.totalDays === 1 ? '' : 's'}`;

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

  async checkOut(payload: { notes?: string; eod?: EodWorkUpdate } = {}): Promise<CheckoutResult> {
    const res = await apiClient.post<ApiEnvelope<CheckoutResult>>(
      '/attendance/check-out',
      payload
    );
    return res.data.data;
  },

  async getAttendanceSettings(): Promise<AttendanceSettings> {
    const res = await apiClient.get<ApiEnvelope<AttendanceSettings>>('/settings/attendance');
    return res.data.data;
  },

  async updateAttendanceSettings(
    payload: Partial<Omit<AttendanceSettings, 'timezone'>>
  ): Promise<AttendanceSettings> {
    const res = await apiClient.patch<ApiEnvelope<AttendanceSettings>>(
      '/settings/attendance',
      payload
    );
    return res.data.data;
  },

  async listAttendance(params: {
    page?: number;
    limit?: number;
    search?: string;
    employeeId?: string;
    departmentId?: string;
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

  async getLeaveBalances(year?: number): Promise<LeaveBalanceItem[]> {
    const res = await apiClient.get<ApiEnvelope<LeaveBalanceItem[]>>('/leave/balances', {
      params: { year },
    });
    return res.data.data;
  },

  async getEmployeeBalances(employeeId: string, year?: number): Promise<LeaveBalanceItem[]> {
    const res = await apiClient.get<ApiEnvelope<LeaveBalanceItem[]>>(
      `/leave/employees/${employeeId}/balances`,
      { params: { year } }
    );
    return res.data.data;
  },

  async getEmployeeLeaveHistory(
    employeeId: string,
    params: { page?: number; limit?: number; year?: number; leaveTypeId?: string; status?: string }
  ): Promise<{ items: LeaveRequestItem[]; meta: PaginationMeta }> {
    const res = await apiClient.get<ApiEnvelope<LeaveRequestItem[]> & { meta: PaginationMeta }>(
      `/leave/employees/${employeeId}/history`,
      { params }
    );
    return { items: res.data.data, meta: res.data.meta };
  },

  async adjustBalance(
    balanceId: string,
    payload: { allocated?: number; carryForward?: number; reason: string }
  ): Promise<LeaveBalanceItem> {
    const res = await apiClient.patch<ApiEnvelope<LeaveBalanceItem>>(
      `/leave/balances/${balanceId}/adjust`,
      payload
    );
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
    year?: number;
  }): Promise<{ items: LeaveRequestItem[]; meta: PaginationMeta }> {
    const res = await apiClient.get<
      ApiEnvelope<LeaveRequestItem[]> & { meta: PaginationMeta }
    >('/leave/requests', { params });
    return { items: res.data.data, meta: res.data.meta };
  },

  async submitLeave(payload: {
    leaveTypeId: string;
    startDate: string;
    endDate?: string;
    startTime?: string;
    endTime?: string;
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

  async cancelLeave(id: string, reason?: string): Promise<LeaveRequestItem> {
    const res = await apiClient.patch<ApiEnvelope<LeaveRequestItem>>(
      `/leave/requests/${id}/cancel`,
      { reason }
    );
    return res.data.data;
  },
};
