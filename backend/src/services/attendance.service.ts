import { env } from '../config/env.js';
import { attendanceRepository } from '../repositories/attendance.repository.js';
import { auditLogRepository } from '../repositories/auditLog.repository.js';
import { employeeRepository } from '../repositories/employee.repository.js';
import { AuthenticatedUser } from '../types/auth.types.js';
import { PaginationOptions } from '../types/pagination.types.js';
import { ApiError } from '../utils/ApiError.js';
import { RequestMeta } from './auth.service.js';

const WORK_START_HOUR = 9;
const WORK_START_MINUTE = 30;
const HALF_DAY_THRESHOLD_MINUTES = 240;

const getOrgDateInfo = (date: Date) => {
  const dateKey = new Intl.DateTimeFormat('en-CA', {
    timeZone: env.orgTimezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);

  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: env.orgTimezone,
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
  }).formatToParts(date);

  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? 0);
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? 0);

  return { dateKey, hour, minute };
};

export class AttendanceService {
  private async resolveEmployeeId(user: AuthenticatedUser): Promise<string> {
    if (user.employeeId) return user.employeeId;
    const emp = await employeeRepository.findOne({ email: user.email });
    if (emp) return String(emp._id);
    throw new ApiError(
      400,
      'Your user account is not linked to an employee profile. Contact HR.'
    );
  }

  async checkIn(user: AuthenticatedUser, notes: string | undefined, meta: RequestMeta) {
    const employeeId = await this.resolveEmployeeId(user);
    const now = new Date();
    const { dateKey, hour, minute } = getOrgDateInfo(now);

    const existing = await attendanceRepository.findByEmployeeAndDate(employeeId, dateKey);
    if (existing) {
      throw new ApiError(409, `You have already checked in for ${dateKey}`);
    }

    const totalMinutesNow = hour * 60 + minute;
    const startMinutes = WORK_START_HOUR * 60 + WORK_START_MINUTE;
    const lateMinutes = Math.max(0, totalMinutesNow - startMinutes);
    const isLate = lateMinutes > 0;

    const record = await attendanceRepository.create({
      employeeId: employeeId as unknown as never,
      dateKey,
      checkInAt: now,
      workingMinutes: 0,
      status: isLate ? 'late' : 'present',
      isLate,
      lateMinutes,
      notes,
    });

    await auditLogRepository.create({
      actorUserId: user.userId as unknown as never,
      action: 'attendance.check_in',
      entityType: 'Attendance',
      entityId: record._id as never,
      metadata: { dateKey, isLate, lateMinutes },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return record;
  }

  async checkOut(user: AuthenticatedUser, notes: string | undefined, meta: RequestMeta) {
    const employeeId = await this.resolveEmployeeId(user);
    const now = new Date();
    const { dateKey } = getOrgDateInfo(now);

    const record = await attendanceRepository.findByEmployeeAndDate(employeeId, dateKey);
    if (!record) {
      throw new ApiError(400, 'Cannot check out without checking in first today');
    }
    if (record.checkOutAt) {
      throw new ApiError(409, 'You have already checked out today');
    }

    const workingMinutes = Math.max(
      0,
      Math.round((now.getTime() - record.checkInAt.getTime()) / 60000)
    );

    record.checkOutAt = now;
    record.workingMinutes = workingMinutes;
    if (workingMinutes < HALF_DAY_THRESHOLD_MINUTES && record.status !== 'late') {
      record.status = 'half_day';
    }
    if (notes) {
      record.notes = record.notes ? `${record.notes} | ${notes}` : notes;
    }

    await record.save();

    await auditLogRepository.create({
      actorUserId: user.userId as unknown as never,
      action: 'attendance.check_out',
      entityType: 'Attendance',
      entityId: record._id as never,
      metadata: { dateKey, workingMinutes },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return record;
  }

  async getTodayStatus(user: AuthenticatedUser) {
    try {
      const employeeId = await this.resolveEmployeeId(user);
      const { dateKey } = getOrgDateInfo(new Date());
      return attendanceRepository.findByEmployeeAndDate(employeeId, dateKey);
    } catch {
      return null;
    }
  }

  async listAttendance(
    user: AuthenticatedUser,
    pagination: PaginationOptions,
    filters: {
      employeeId?: string;
      dateKey?: string;
      dateFrom?: string;
      dateTo?: string;
      month?: string;
      status?: string;
    }
  ) {
    const canManageAll = user.permissions.includes('attendance.manage');
    const query: Record<string, unknown> = {};

    if (!canManageAll) {
      query.employeeId = await this.resolveEmployeeId(user);
    } else if (filters.employeeId) {
      query.employeeId = filters.employeeId;
    } else if (pagination.search) {
      const matchingEmployees = await employeeRepository.findMany({
        $or: [
          { firstName: { $regex: pagination.search, $options: 'i' } },
          { lastName: { $regex: pagination.search, $options: 'i' } },
          { employeeCode: { $regex: pagination.search, $options: 'i' } },
        ],
      });
      query.employeeId = { $in: matchingEmployees.map((e) => e._id) };
    }

    if (filters.dateKey) {
      query.dateKey = filters.dateKey;
    } else if (filters.dateFrom || filters.dateTo) {
      const dateRange: Record<string, string> = {};
      if (filters.dateFrom) dateRange.$gte = filters.dateFrom;
      if (filters.dateTo) dateRange.$lte = filters.dateTo;
      query.dateKey = dateRange;
    } else if (filters.month) {
      query.dateKey = { $regex: `^${filters.month}` };
    }

    if (filters.status) {
      query.status = filters.status;
    }

    return attendanceRepository.findPaginatedWithEmployee(query, pagination);
  }
}

export const attendanceService = new AttendanceService();
