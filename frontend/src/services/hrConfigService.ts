import { apiClient } from './api';
import { ApiEnvelope } from './healthService';
import { PaginationMeta } from './roleService';

export type LeaveAccrualMethod = 'annual' | 'monthly' | 'quarterly' | 'manual';
export type LeaveUnit = 'days' | 'hours';
export type HolidayType = 'public' | 'national' | 'festival' | 'company' | 'optional' | 'regional';
export type WeekdayScheduleStatus = 'working' | 'half_day' | 'weekly_off';

export interface LeavePolicyItem {
  _id: string;
  name: string;
  code: string;
  description?: string;
  defaultDaysPerYear: number;
  monthlyAllocation: number;
  accrualMethod: LeaveAccrualMethod;
  maxAccumulation: number;
  carryForwardEnabled: boolean;
  carryForwardLimit: number;
  minDuration: number;
  maxConsecutiveDays: number;
  halfDayAllowed: boolean;
  isPaid: boolean;
  unit: LeaveUnit;
  allowNegativeBalance: boolean;
  applicableCategories: string[];
  effectiveStartDate?: string;
  effectiveEndDate?: string;
  isActive: boolean;
}

export interface HolidayItem {
  _id: string;
  name: string;
  dateKey: string;
  year: number;
  type: HolidayType;
  description?: string;
  isPaid: boolean;
  isOptional: boolean;
  status: 'active' | 'inactive';
}

export interface WorkingDayConfig {
  weekday: number;
  label: string;
  status: WeekdayScheduleStatus;
  workingHours: number;
}

export interface LeaveYearSettings {
  currentYear: number;
  startMonth: number;
  startDay: number;
  accrualDayOfMonth: number;
  prorationForNewJoiners: boolean;
  deductLeaveOnHoliday: boolean;
}

export interface AttendancePolicySettings {
  checkoutReminderEnabled: boolean;
  checkoutReminderTime: string;
  workingDays: number[];
  eodRequiredOnCheckout: boolean;
  eodAutoGenerate: boolean;
  eodAutoGenerateTime: string;
  officialCheckInTime: string;
  officialCheckOutTime: string;
  gracePeriodMinutes: number;
  halfDayThresholdMinutes: number;
  minWorkingHours: number;
  overtimeThresholdMinutes: number;
  breakDurationMinutes: number;
  timezone: string;
  weekendAttendancePolicy: 'off' | 'optional' | 'overtime';
  holidayAttendancePolicy: 'off' | 'optional' | 'overtime';
}

export interface MonthlyEmployeeSummary {
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  department: string;
  designation: string;
  workingDays: number;
  presentDays: number;
  completeCheckInOutDays: number;
  missingCheckOutDays: number;
  lateDays: number;
  halfDays: number;
  absentDays: number;
  leaveDays: number;
  weeklyOffDays: number;
  holidayDays: number;
  attendancePercentage: number;
}

export interface DailyAttendanceDetail {
  dateKey: string;
  dayName: string;
  checkInAt: string | null;
  checkOutAt: string | null;
  workingMinutes: number;
  lateMinutes: number;
  status: string;
  notes: string | null;
  holidayName: string | null;
  leaveTypeName: string | null;
}

export const hrConfigService = {
  async getOverview() {
    const res = await apiClient.get<
      ApiEnvelope<{
        leaveTypes: LeavePolicyItem[];
        activeLeavePoliciesCount: number;
        totalLeaveTypesCount: number;
        leaveYear: LeaveYearSettings;
        totalHolidays: number;
        workingDays: WorkingDayConfig[];
        attendance: AttendancePolicySettings;
      }>
    >('/hr-config/overview');
    return res.data.data;
  },

  async listLeavePolicies(): Promise<LeavePolicyItem[]> {
    const res = await apiClient.get<ApiEnvelope<LeavePolicyItem[]>>('/hr-config/leave-policies');
    return res.data.data;
  },

  async createLeavePolicy(payload: Partial<LeavePolicyItem> & { reason?: string }) {
    const res = await apiClient.post<ApiEnvelope<LeavePolicyItem>>('/hr-config/leave-policies', payload);
    return res.data.data;
  },

  async updateLeavePolicy(id: string, payload: Partial<LeavePolicyItem> & { reason?: string }) {
    const res = await apiClient.patch<ApiEnvelope<LeavePolicyItem>>(
      `/hr-config/leave-policies/${id}`,
      payload
    );
    return res.data.data;
  },

  async previewLeaveAllocation(payload: {
    name: string;
    defaultDaysPerYear: number;
    monthlyAllocation?: number;
    accrualMethod: LeaveAccrualMethod;
    unit: LeaveUnit;
    maxAccumulation?: number;
  }) {
    const res = await apiClient.post<
      ApiEnvelope<{
        leaveName: string;
        unit: string;
        accrualMethod: LeaveAccrualMethod;
        annualEntitlement: number;
        monthlyAllocation: number;
        schedule: Array<{ month: string; credited: number; cumulativeBalance: number }>;
      }>
    >('/hr-config/leave-policies/preview', payload);
    return res.data.data;
  },

  async runAccrual(payload: {
    year: number;
    month: number;
    leaveTypeId?: string;
    dryRun?: boolean;
    reason?: string;
  }) {
    const res = await apiClient.post<
      ApiEnvelope<{
        year: number;
        month: number;
        dryRun: boolean;
        creditedCount: number;
        skippedCount: number;
        previewItems: Array<{
          employeeId: string;
          employeeName: string;
          leaveTypeName: string;
          amount: number;
          unit: string;
          status: string;
        }>;
      }>
    >('/hr-config/accrual/run', payload);
    return res.data.data;
  },

  async listBalanceTransactions(params: {
    employeeId?: string;
    leaveTypeId?: string;
    year?: number;
    page?: number;
    limit?: number;
  }) {
    const res = await apiClient.get<
      ApiEnvelope<
        Array<{
          _id: string;
          type: string;
          unit: string;
          amount: number;
          reason?: string;
          createdAt: string;
          employeeId?: { firstName: string; lastName: string; employeeCode: string };
          leaveTypeId?: { name: string; code: string };
        }>
      > & { meta: PaginationMeta }
    >('/hr-config/accrual/transactions', { params });
    return { items: res.data.data, meta: res.data.meta };
  },

  async listHolidays(params: { year?: number; month?: number; type?: string; search?: string }) {
    const res = await apiClient.get<ApiEnvelope<HolidayItem[]>>('/hr-config/holidays', { params });
    return res.data.data;
  },

  async createHoliday(payload: Partial<HolidayItem>) {
    const res = await apiClient.post<ApiEnvelope<HolidayItem>>('/hr-config/holidays', payload);
    return res.data.data;
  },

  async updateHoliday(id: string, payload: Partial<HolidayItem>) {
    const res = await apiClient.patch<ApiEnvelope<HolidayItem>>(`/hr-config/holidays/${id}`, payload);
    return res.data.data;
  },

  async deleteHoliday(id: string) {
    await apiClient.delete(`/hr-config/holidays/${id}`);
  },

  async getWorkingDays() {
    const res = await apiClient.get<ApiEnvelope<WorkingDayConfig[]>>('/hr-config/working-days');
    return res.data.data;
  },

  async updateWorkingDays(days: WorkingDayConfig[], reason?: string) {
    const res = await apiClient.put<ApiEnvelope<WorkingDayConfig[]>>('/hr-config/working-days', {
      days: days.map((d) => ({
        weekday: d.weekday,
        status: d.status,
        workingHours: d.workingHours,
      })),
      reason,
    });
    return res.data.data;
  },

  async getLeaveYear() {
    const res = await apiClient.get<ApiEnvelope<LeaveYearSettings>>('/hr-config/leave-year');
    return res.data.data;
  },

  async updateLeaveYear(payload: Partial<LeaveYearSettings> & { reason?: string }) {
    const res = await apiClient.put<ApiEnvelope<LeaveYearSettings>>('/hr-config/leave-year', payload);
    return res.data.data;
  },

  async getAttendancePolicy() {
    const res = await apiClient.get<ApiEnvelope<AttendancePolicySettings>>(
      '/hr-config/attendance-policy'
    );
    return res.data.data;
  },

  async updateAttendancePolicy(payload: Partial<AttendancePolicySettings>) {
    const res = await apiClient.put<ApiEnvelope<AttendancePolicySettings>>(
      '/hr-config/attendance-policy',
      payload
    );
    return res.data.data;
  },

  async listConfigHistory(params: { configType?: string; page?: number; limit?: number }) {
    const res = await apiClient.get<
      ApiEnvelope<
        Array<{
          _id: string;
          configType: string;
          action: string;
          reason?: string;
          effectiveDate?: string;
          createdAt: string;
          changedByUserId?: { firstName: string; lastName: string; email: string };
        }>
      > & { meta: PaginationMeta }
    >('/hr-config/history', { params });
    return { items: res.data.data, meta: res.data.meta };
  },

  async getAttendanceMaster(params: {
    year: number;
    month: number;
    search?: string;
    employeeCode?: string;
    departmentId?: string;
    designation?: string;
    status?: string;
    page?: number;
    limit?: number;
  }) {
    const res = await apiClient.get<
      ApiEnvelope<{
        year: number;
        month: number;
        expectedWorkingDays: number;
        weeklyOffDays: number;
        holidayDays: number;
        items: MonthlyEmployeeSummary[];
        meta: PaginationMeta;
      }>
    >('/hr-config/attendance-master', { params });
    return res.data.data;
  },

  async getEmployeeDailyAttendance(employeeId: string, year: number, month: number) {
    const res = await apiClient.get<
      ApiEnvelope<{
        employee: {
          _id: string;
          employeeCode: string;
          name: string;
          department: string;
          designation: string;
        };
        year: number;
        month: number;
        days: DailyAttendanceDetail[];
      }>
    >(`/hr-config/attendance-master/${employeeId}/daily`, { params: { year, month } });
    return res.data.data;
  },

  async exportAttendanceMasterCsv(params: {
    year: number;
    month: number;
    search?: string;
    employeeCode?: string;
    departmentId?: string;
    designation?: string;
    status?: string;
  }) {
    const res = await apiClient.get<Blob>('/hr-config/attendance-master/export', {
      params,
      responseType: 'blob',
    });
    return res.data;
  },

  async getEmployeeProfileHrSummary(employeeId: string) {
    const res = await apiClient.get<
      ApiEnvelope<{
        year: number;
        month: number;
        leaveBalances: Array<{
          _id: string;
          unit: 'days' | 'hours';
          allocated: number;
          carryForward: number;
          used: number;
          pending: number;
          available: number;
          leaveTypeId: { _id: string; name: string; code: string; unit: 'days' | 'hours' } | null;
        }>;
        attendanceSummary: MonthlyEmployeeSummary | null;
      }>
    >(`/hr-config/employees/${employeeId}/profile-summary`);
    return res.data.data;
  },

  async getHolidayCalendar(params?: { year?: number; type?: string }) {
    const res = await apiClient.get<ApiEnvelope<HolidayItem[]>>('/hr-config/holidays/calendar', {
      params,
    });
    return res.data.data;
  },

  async getCelebrations(params?: { month?: number; upcomingDays?: number }) {
    const res = await apiClient.get<
      ApiEnvelope<{
        todayKey: string;
        targetMonth: number;
        todaysBirthdays: Array<{
          employeeId: string;
          employeeCode: string;
          firstName: string;
          lastName: string;
          designation: string;
          departmentName?: string;
          month: number;
          day: number;
          daysUntil: number;
        }>;
        upcomingBirthdays: Array<{
          employeeId: string;
          employeeCode: string;
          firstName: string;
          lastName: string;
          designation: string;
          departmentName?: string;
          month: number;
          day: number;
          daysUntil: number;
        }>;
        monthlyBirthdays: Array<{
          employeeId: string;
          employeeCode: string;
          firstName: string;
          lastName: string;
          designation: string;
          departmentName?: string;
          month: number;
          day: number;
          daysUntil: number;
        }>;
        todaysAnniversaries: Array<{
          employeeId: string;
          employeeCode: string;
          firstName: string;
          lastName: string;
          designation: string;
          departmentName?: string;
          month: number;
          day: number;
          daysUntil: number;
          yearsOfService?: number;
          isMilestone?: boolean;
        }>;
        upcomingAnniversaries: Array<{
          employeeId: string;
          employeeCode: string;
          firstName: string;
          lastName: string;
          designation: string;
          departmentName?: string;
          month: number;
          day: number;
          daysUntil: number;
          yearsOfService?: number;
          isMilestone?: boolean;
        }>;
        monthlyAnniversaries: Array<{
          employeeId: string;
          employeeCode: string;
          firstName: string;
          lastName: string;
          designation: string;
          departmentName?: string;
          month: number;
          day: number;
          daysUntil: number;
          yearsOfService?: number;
          isMilestone?: boolean;
        }>;
      }>
    >('/hr-config/celebrations', { params });
    return res.data.data;
  },
};
