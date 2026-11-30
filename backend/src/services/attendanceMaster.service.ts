import { Types } from 'mongoose';
import { Attendance, Employee, Holiday, LeaveRequest } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { escapeRegex } from '../utils/regex.js';
import { settingsService } from './settings.service.js';

const pad2 = (n: number) => String(n).padStart(2, '0');
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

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

export class AttendanceMasterService {
  private buildMonthDateKeys(year: number, month: number): string[] {
    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const prefix = `${year}-${pad2(month)}`;
    const keys: string[] = [];
    for (let d = 1; d <= daysInMonth; d++) {
      keys.push(`${prefix}-${pad2(d)}`);
    }
    return keys;
  }

  async getMonthlySummary(filters: {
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
    const page = Math.max(1, filters.page ?? 1);
    const limit = Math.min(100, Math.max(1, filters.limit ?? 20));
    const { year, month } = filters;
    const dateKeys = this.buildMonthDateKeys(year, month);
    const monthStart = new Date(`${dateKeys[0]}T00:00:00.000Z`);
    const monthEnd = new Date(`${dateKeys[dateKeys.length - 1]}T23:59:59.999Z`);

    const [schedule, holidays] = await Promise.all([
      settingsService.getWorkingDaysSchedule(),
      Holiday.find({
        year,
        dateKey: { $in: dateKeys },
        status: 'active',
        isOptional: false,
      }).lean(),
    ]);

    const scheduleByDay = new Map(schedule.map((s) => [s.weekday, s]));
    const holidaySet = new Set(holidays.map((h) => h.dateKey));

    let expectedWorkingDays = 0;
    let weeklyOffDays = 0;
    let holidayDays = 0;
    for (const dk of dateKeys) {
      const weekday = new Date(`${dk}T00:00:00.000Z`).getUTCDay();
      const dayCfg = scheduleByDay.get(weekday);
      if (dayCfg?.status === 'weekly_off') {
        weeklyOffDays += 1;
      } else if (holidaySet.has(dk)) {
        holidayDays += 1;
      } else {
        expectedWorkingDays += 1;
      }
    }

    const empFilter: Record<string, unknown> = {
      employmentStatus: { $ne: 'terminated' },
    };
    if (filters.departmentId) empFilter.departmentId = new Types.ObjectId(filters.departmentId);
    if (filters.designation) {
      empFilter.designation = { $regex: escapeRegex(filters.designation), $options: 'i' };
    }
    if (filters.employeeCode) {
      empFilter.employeeCode = { $regex: escapeRegex(filters.employeeCode), $options: 'i' };
    }
    if (filters.search?.trim()) {
      const pat = escapeRegex(filters.search.trim());
      empFilter.$or = [
        { firstName: { $regex: pat, $options: 'i' } },
        { lastName: { $regex: pat, $options: 'i' } },
        { employeeCode: { $regex: pat, $options: 'i' } },
        { email: { $regex: pat, $options: 'i' } },
      ];
    }

    const [employees, totalItems] = await Promise.all([
      Employee.find(empFilter)
        .select('firstName lastName employeeCode designation departmentId')
        .populate({ path: 'departmentId', select: 'name' })
        .sort({ firstName: 1, lastName: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Employee.countDocuments(empFilter),
    ]);

    const empIds = employees.map((e) => e._id);
    const [attendanceRecords, approvedLeaves] = await Promise.all([
      Attendance.find({
        employeeId: { $in: empIds },
        dateKey: { $in: dateKeys },
      }).lean(),
      LeaveRequest.find({
        employeeId: { $in: empIds },
        status: 'approved',
        startDate: { $lte: monthEnd },
        endDate: { $gte: monthStart },
      }).lean(),
    ]);

    const attByEmp = new Map<string, Map<string, (typeof attendanceRecords)[number]>>();
    for (const rec of attendanceRecords) {
      const eid = String(rec.employeeId);
      let m = attByEmp.get(eid);
      if (!m) {
        m = new Map();
        attByEmp.set(eid, m);
      }
      m.set(rec.dateKey, rec);
    }

    const leavesByEmp = new Map<string, Set<string>>();
    for (const lr of approvedLeaves) {
      const eid = String(lr.employeeId);
      let set = leavesByEmp.get(eid);
      if (!set) {
        set = new Set();
        leavesByEmp.set(eid, set);
      }
      const sKey = new Date(lr.startDate).toISOString().slice(0, 10);
      const eKey = new Date(lr.endDate).toISOString().slice(0, 10);
      for (const dk of dateKeys) {
        if (dk >= sKey && dk <= eKey) {
          const weekday = new Date(`${dk}T00:00:00.000Z`).getUTCDay();
          if (scheduleByDay.get(weekday)?.status !== 'weekly_off' && !holidaySet.has(dk)) {
            set.add(dk);
          }
        }
      }
    }

    const todayKey = new Date().toISOString().slice(0, 10);

    let items: MonthlyEmployeeSummary[] = employees.map((emp) => {
      const eid = String(emp._id);
      const attMap = attByEmp.get(eid) ?? new Map();
      const leaveSet = leavesByEmp.get(eid) ?? new Set();

      let presentDays = 0;
      let completeCheckInOutDays = 0;
      let missingCheckOutDays = 0;
      let lateDays = 0;
      let halfDays = 0;
      let absentDays = 0;

      for (const dk of dateKeys) {
        const weekday = new Date(`${dk}T00:00:00.000Z`).getUTCDay();
        const isWeeklyOff = scheduleByDay.get(weekday)?.status === 'weekly_off';
        const isHoliday = holidaySet.has(dk);
        if (isWeeklyOff || isHoliday) continue;

        const rec = attMap.get(dk);
        if (rec) {
          presentDays += 1;
          if (rec.checkOutAt) {
            completeCheckInOutDays += 1;
          } else {
            missingCheckOutDays += 1;
          }
          if (rec.isLate || rec.status === 'late') lateDays += 1;
          if (rec.status === 'half_day') halfDays += 1;
        } else if (!leaveSet.has(dk) && dk <= todayKey) {
          absentDays += 1;
        }
      }

      const leaveDays = leaveSet.size;
      const denom = Math.max(1, expectedWorkingDays - leaveDays);
      const effectiveCompleted = completeCheckInOutDays - halfDays * 0.5;
      const attendancePercentage =
        expectedWorkingDays > 0
          ? Math.min(100, Math.max(0, Math.round((effectiveCompleted / denom) * 1000) / 10))
          : 0;

      const dept = emp.departmentId as unknown as { name?: string } | null;

      return {
        employeeId: eid,
        employeeCode: emp.employeeCode,
        employeeName: `${emp.firstName} ${emp.lastName}`.trim(),
        department: dept?.name ?? '—',
        designation: emp.designation ?? '—',
        workingDays: expectedWorkingDays,
        presentDays,
        completeCheckInOutDays,
        missingCheckOutDays,
        lateDays,
        halfDays,
        absentDays,
        leaveDays,
        weeklyOffDays,
        holidayDays,
        attendancePercentage,
      };
    });

    if (filters.status === 'missing_checkout') {
      items = items.filter((i) => i.missingCheckOutDays > 0);
    } else if (filters.status === 'late') {
      items = items.filter((i) => i.lateDays > 0);
    } else if (filters.status === 'absent') {
      items = items.filter((i) => i.absentDays > 0);
    }

    return {
      year,
      month,
      expectedWorkingDays,
      weeklyOffDays,
      holidayDays,
      items,
      meta: {
        page,
        limit,
        totalItems,
        totalPages: Math.max(1, Math.ceil(totalItems / limit)),
      },
    };
  }

  async getEmployeeDailyDetails(employeeId: string, year: number, month: number) {
    const emp = await Employee.findById(employeeId)
      .select('firstName lastName employeeCode designation departmentId')
      .populate({ path: 'departmentId', select: 'name' })
      .lean();
    if (!emp) throw new ApiError(404, 'Employee not found');

    const dateKeys = this.buildMonthDateKeys(year, month);
    const monthStart = new Date(`${dateKeys[0]}T00:00:00.000Z`);
    const monthEnd = new Date(`${dateKeys[dateKeys.length - 1]}T23:59:59.999Z`);
    const todayKey = new Date().toISOString().slice(0, 10);

    const [schedule, holidays, attendanceRecords, approvedLeaves] = await Promise.all([
      settingsService.getWorkingDaysSchedule(),
      Holiday.find({ year, dateKey: { $in: dateKeys }, status: 'active' }).lean(),
      Attendance.find({
        employeeId: new Types.ObjectId(employeeId),
        dateKey: { $in: dateKeys },
      }).lean(),
      LeaveRequest.find({
        employeeId: new Types.ObjectId(employeeId),
        status: 'approved',
        startDate: { $lte: monthEnd },
        endDate: { $gte: monthStart },
      })
        .populate({ path: 'leaveTypeId', select: 'name code' })
        .lean(),
    ]);

    const scheduleByDay = new Map(schedule.map((s) => [s.weekday, s]));
    const holidayByDate = new Map(holidays.map((h) => [h.dateKey, h]));
    const attByDate = new Map(attendanceRecords.map((a) => [a.dateKey, a]));

    const leaveByDate = new Map<string, { leaveTypeName: string; reason: string }>();
    for (const lr of approvedLeaves) {
      const sKey = new Date(lr.startDate).toISOString().slice(0, 10);
      const eKey = new Date(lr.endDate).toISOString().slice(0, 10);
      const lt = lr.leaveTypeId as unknown as { name?: string } | null;
      for (const dk of dateKeys) {
        if (dk >= sKey && dk <= eKey) {
          leaveByDate.set(dk, {
            leaveTypeName: lt?.name ?? 'Leave',
            reason: lr.reason,
          });
        }
      }
    }

    const days = dateKeys.map((dk) => {
      const weekday = new Date(`${dk}T00:00:00.000Z`).getUTCDay();
      const dayName = DAY_NAMES[weekday];
      const dayCfg = scheduleByDay.get(weekday);
      const holiday = holidayByDate.get(dk);
      const att = attByDate.get(dk);
      const leave = leaveByDate.get(dk);

      let displayStatus = 'Upcoming';
      if (att) {
        if (!att.checkOutAt) displayStatus = 'Missing Check-out';
        else if (att.status === 'half_day') displayStatus = 'Half Day';
        else if (att.isLate || att.status === 'late') displayStatus = 'Late';
        else displayStatus = 'Present';
      } else if (dayCfg?.status === 'weekly_off') {
        displayStatus = 'Weekly Off';
      } else if (holiday && !holiday.isOptional) {
        displayStatus = 'Holiday';
      } else if (leave) {
        displayStatus = 'Approved Leave';
      } else if (dk <= todayKey) {
        displayStatus = 'Absent';
      }

      return {
        dateKey: dk,
        dayName,
        checkInAt: att?.checkInAt ?? null,
        checkOutAt: att?.checkOutAt ?? null,
        workingMinutes: att?.workingMinutes ?? 0,
        lateMinutes: att?.lateMinutes ?? 0,
        status: displayStatus,
        notes: att?.notes ?? null,
        holidayName: holiday?.name ?? null,
        leaveTypeName: leave?.leaveTypeName ?? null,
      };
    });

    const dept = emp.departmentId as unknown as { name?: string } | null;
    return {
      employee: {
        _id: String(emp._id),
        employeeCode: emp.employeeCode,
        name: `${emp.firstName} ${emp.lastName}`.trim(),
        department: dept?.name ?? '—',
        designation: emp.designation ?? '—',
      },
      year,
      month,
      days,
    };
  }

  async exportMonthlySummaryCsv(filters: Parameters<AttendanceMasterService['getMonthlySummary']>[0]) {
    const result = await this.getMonthlySummary({ ...filters, page: 1, limit: 1000 });
    const headers = [
      'Employee ID',
      'Employee Name',
      'Department',
      'Designation',
      'Working Days',
      'Present',
      'Complete Check-in/out',
      'Missing Check-out',
      'Late',
      'Half Day',
      'Absent',
      'Leave',
      'Weekly Off',
      'Holidays',
      'Attendance %',
    ];
    const escape = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = result.items.map((r) =>
      [
        r.employeeCode,
        r.employeeName,
        r.department,
        r.designation,
        r.workingDays,
        r.presentDays,
        r.completeCheckInOutDays,
        r.missingCheckOutDays,
        r.lateDays,
        r.halfDays,
        r.absentDays,
        r.leaveDays,
        r.weeklyOffDays,
        r.holidayDays,
        `${r.attendancePercentage}%`,
      ]
        .map(escape)
        .join(',')
    );
    return [headers.map(escape).join(','), ...rows].join('\n');
  }
}

export const attendanceMasterService = new AttendanceMasterService();
