import { Attendance, AuditLog } from '../models/index.js';
import { dispatchEodReport } from '../jobs/dispatcher.js';
import { emitToUser } from '../sockets/socket.js';
import { getOrgTimeParts, parseHHmm, shiftDateKey } from '../utils/orgTime.js';
import { withTransaction } from '../utils/transaction.js';
import { attendanceRepository } from '../repositories/attendance.repository.js';
import { auditLogRepository } from '../repositories/auditLog.repository.js';
import { employeeRepository } from '../repositories/employee.repository.js';
import { AuthenticatedUser } from '../types/auth.types.js';
import { PaginationOptions } from '../types/pagination.types.js';
import { ApiError } from '../utils/ApiError.js';
import { RequestMeta } from './auth.service.js';
import { EodWorkUpdate, eodService } from './eod.service.js';
import { settingsService } from './settings.service.js';

const WORK_START_HOUR = 9;
const WORK_START_MINUTE = 30;
const HALF_DAY_THRESHOLD_MINUTES = 240;

const getOrgDateInfo = (date: Date) => {
  const { dateKey, hour, minute } = getOrgTimeParts(date);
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

    const settings = await settingsService.getAttendanceSettings();
    const startMinutes = parseHHmm(settings.officialCheckInTime) ?? 9 * 60 + 30;
    const graceMinutes = settings.gracePeriodMinutes ?? 0;
    const totalMinutesNow = hour * 60 + minute;
    const lateMinutes = Math.max(0, totalMinutesNow - (startMinutes + graceMinutes));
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

    emitToUser(user.userId, 'attendance:updated', record.toObject());
    return record;
  }

  /** Today's record, or an overnight record from yesterday that is still open. */
  private async findOpenOrTodayRecord(employeeId: string, dateKey: string) {
    const today = await attendanceRepository.findByEmployeeAndDate(employeeId, dateKey);
    if (today) return today;
    return Attendance.findOne({
      employeeId,
      dateKey: shiftDateKey(dateKey, -1),
      checkOutAt: { $exists: false },
    });
  }

  async checkOut(
    user: AuthenticatedUser,
    input: { notes?: string; eod?: EodWorkUpdate },
    meta: RequestMeta
  ) {
    const employeeId = await this.resolveEmployeeId(user);
    const settings = await settingsService.getAttendanceSettings();
    const workCompleted = input.eod?.workCompleted?.trim();
    if (settings.eodRequiredOnCheckout && !workCompleted) {
      throw new ApiError(
        400,
        'Your EOD update is required before checkout. Describe the work you completed today.'
      );
    }

    // Server-side timestamp only: the client never supplies checkout time.
    const now = new Date();
    const { dateKey } = getOrgDateInfo(now);

    const record = await this.findOpenOrTodayRecord(employeeId, dateKey);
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
    const halfDayThreshold = settings.halfDayThresholdMinutes ?? HALF_DAY_THRESHOLD_MINUTES;
    const nextStatus =
      workingMinutes < halfDayThreshold && record.status !== 'late'
        ? 'half_day'
        : record.status;
    const nextNotes = input.notes
      ? record.notes
        ? `${record.notes} | ${input.notes}`
        : input.notes
      : record.notes;

    const { updated, eod } = await withTransaction(async (session) => {
      // Conditional update: a second checkout (other tab/device) cannot succeed.
      const saved = await Attendance.findOneAndUpdate(
        { _id: record._id, checkOutAt: { $exists: false } },
        {
          $set: {
            checkOutAt: now,
            workingMinutes,
            status: nextStatus,
            ...(nextNotes ? { notes: nextNotes } : {}),
          },
        },
        { session, returnDocument: 'after' }
      ).lean();
      if (!saved) {
        throw new ApiError(409, 'You have already checked out today');
      }

      const eodResult = await eodService.createForCheckout(
        {
          employeeId,
          userId: user.userId,
          attendanceId: record._id as never,
          dateKey: record.dateKey,
          workUpdate: input.eod,
        },
        session
      );

      await AuditLog.create(
        [
          {
            actorUserId: user.userId,
            action: 'attendance.check_out',
            entityType: 'Attendance',
            entityId: record._id,
            metadata: {
              dateKey: record.dateKey,
              workingMinutes,
              eodReportId: String(eodResult.report._id),
              eodSubmitted: Boolean(workCompleted),
            },
            ipAddress: meta.ipAddress,
            userAgent: meta.userAgent,
          },
        ],
        { session }
      );

      return { updated: saved, eod: eodResult };
    });

    // Report generation and delivery run in the background (BullMQ or fallback).
    if (eod.created) {
      await dispatchEodReport(String(eod.report._id));
    }
    // Keep other open sessions of this user in sync.
    emitToUser(user.userId, 'attendance:updated', updated);

    return {
      ...updated,
      eodReport: {
        _id: String(eod.report._id),
        status: eod.report.status,
        source: eod.report.source,
        alreadyExisted: !eod.created,
      },
    };
  }

  async getTodayStatus(user: AuthenticatedUser) {
    try {
      const employeeId = await this.resolveEmployeeId(user);
      const { dateKey } = getOrgDateInfo(new Date());
      return this.findOpenOrTodayRecord(employeeId, dateKey);
    } catch {
      return null;
    }
  }

  async listAttendance(
    user: AuthenticatedUser,
    pagination: PaginationOptions,
    filters: {
      employeeId?: string;
      departmentId?: string;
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
    } else if (filters.departmentId || pagination.search) {
      const empFilter: Record<string, unknown> = {};
      if (filters.departmentId) empFilter.departmentId = filters.departmentId;
      if (pagination.search) {
        empFilter.$or = [
          { firstName: { $regex: pagination.search, $options: 'i' } },
          { lastName: { $regex: pagination.search, $options: 'i' } },
          { employeeCode: { $regex: pagination.search, $options: 'i' } },
        ];
      }
      const matchingEmployees = await employeeRepository.findMany(empFilter);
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

    if (filters.status === 'missing_checkout') {
      query.checkInAt = { $ne: null };
      query.checkOutAt = null;
    } else if (filters.status) {
      query.status = filters.status;
    }

    return attendanceRepository.findPaginatedWithEmployee(query, pagination);
  }
}

export const attendanceService = new AttendanceService();
