import {
  Attendance,
  Department,
  Employee,
  LeaveRequest,
  Project,
  Task,
} from '../models/index.js';

export interface ReportFilters {
  year?: number;
  month?: number;
  startDate?: string;
  endDate?: string;
}

const buildDateRangeMatch = (
  field: string,
  filters: ReportFilters
): Record<string, unknown> => {
  if (filters.startDate || filters.endDate) {
    const range: Record<string, Date> = {};
    if (filters.startDate) range.$gte = new Date(filters.startDate);
    if (filters.endDate) {
      const end = new Date(filters.endDate);
      end.setUTCHours(23, 59, 59, 999);
      range.$lte = end;
    }
    return { [field]: range };
  }

  if (filters.year) {
    const startMonth = filters.month ? filters.month - 1 : 0;
    const endMonth = filters.month ? filters.month : 12;
    const start = new Date(Date.UTC(filters.year, startMonth, 1));
    const end = new Date(Date.UTC(filters.year, endMonth, 0, 23, 59, 59, 999));
    return { [field]: { $gte: start, $lte: end } };
  }

  return {};
};

const escapeCsv = (value: unknown): string => {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

const toCsv = (headers: string[], rows: Array<Array<unknown>>): string => {
  const lines = [headers.map(escapeCsv).join(',')];
  for (const row of rows) {
    lines.push(row.map(escapeCsv).join(','));
  }
  return lines.join('\n');
};

export class ReportService {
  async getAnalyticsOverview(filters: ReportFilters) {
    const attendanceMatch = buildDateRangeMatch('checkInAt', filters);
    const leaveMatch = buildDateRangeMatch('startDate', filters);
    const taskMatch = buildDateRangeMatch('createdAt', filters);

    const [
      employeeByStatus,
      departmentStats,
      attendanceTrends,
      leaveTrends,
      projectStats,
      taskStats,
    ] = await Promise.all([
      Employee.aggregate([
        { $group: { _id: '$employmentStatus', count: { $sum: 1 } } },
        { $project: { _id: 0, status: '$_id', count: 1 } },
      ]),
      Department.aggregate([
        {
          $lookup: {
            from: 'employees',
            localField: '_id',
            foreignField: 'departmentId',
            as: 'employees',
          },
        },
        {
          $project: {
            _id: 0,
            name: 1,
            code: 1,
            isActive: 1,
            headcount: { $size: '$employees' },
            activeHeadcount: {
              $size: {
                $filter: {
                  input: '$employees',
                  as: 'e',
                  cond: { $eq: ['$$e.employmentStatus', 'active'] },
                },
              },
            },
          },
        },
        { $sort: { headcount: -1 } },
      ]),
      Attendance.aggregate([
        { $match: attendanceMatch },
        {
          $group: {
            _id: { $substrBytes: ['$dateKey', 0, 7] },
            totalRecords: { $sum: 1 },
            present: {
              $sum: { $cond: [{ $eq: ['$status', 'present'] }, 1, 0] },
            },
            late: {
              $sum: { $cond: [{ $eq: ['$status', 'late'] }, 1, 0] },
            },
            avgWorkingMinutes: { $avg: '$workingMinutes' },
          },
        },
        {
          $project: {
            _id: 0,
            month: '$_id',
            totalRecords: 1,
            present: 1,
            late: 1,
            avgWorkingHours: {
              $round: [{ $divide: ['$avgWorkingMinutes', 60] }, 1],
            },
          },
        },
        { $sort: { month: 1 } },
      ]),
      LeaveRequest.aggregate([
        { $match: leaveMatch },
        {
          $lookup: {
            from: 'leave_types',
            localField: 'leaveTypeId',
            foreignField: '_id',
            as: 'leaveType',
          },
        },
        { $unwind: { path: '$leaveType', preserveNullAndEmptyArrays: true } },
        {
          $group: {
            _id: {
              type: { $ifNull: ['$leaveType.name', 'Unknown'] },
              status: '$status',
            },
            requests: { $sum: 1 },
            totalDays: { $sum: '$totalDays' },
          },
        },
        {
          $project: {
            _id: 0,
            leaveType: '$_id.type',
            status: '$_id.status',
            requests: 1,
            totalDays: 1,
          },
        },
      ]),
      Project.aggregate([
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 },
            avgProgress: { $avg: '$progress' },
          },
        },
        {
          $project: {
            _id: 0,
            status: '$_id',
            count: 1,
            avgProgress: { $round: ['$avgProgress', 0] },
          },
        },
      ]),
      Task.aggregate([
        { $match: taskMatch },
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 },
          },
        },
        { $project: { _id: 0, status: '$_id', count: 1 } },
      ]),
    ]);

    return {
      employeeByStatus,
      departmentStats,
      attendanceTrends,
      leaveTrends,
      projectStats,
      taskStats,
    };
  }

  async exportCsv(
    type: 'employees' | 'attendance' | 'leave' | 'projects' | 'tasks' | 'departments',
    filters: ReportFilters
  ): Promise<{ filename: string; csv: string }> {
    const overview = await this.getAnalyticsOverview(filters);

    switch (type) {
      case 'employees':
        return {
          filename: 'worksphere-employee-statistics.csv',
          csv: toCsv(
            ['Employment Status', 'Count'],
            overview.employeeByStatus.map((r) => [r.status, r.count])
          ),
        };
      case 'departments':
        return {
          filename: 'worksphere-department-statistics.csv',
          csv: toCsv(
            ['Department', 'Code', 'Active', 'Total Headcount', 'Active Headcount'],
            overview.departmentStats.map((d) => [
              d.name,
              d.code,
              d.isActive,
              d.headcount,
              d.activeHeadcount,
            ])
          ),
        };
      case 'attendance':
        return {
          filename: 'worksphere-attendance-trends.csv',
          csv: toCsv(
            ['Month', 'Total Records', 'On Time', 'Late', 'Avg Working Hours'],
            overview.attendanceTrends.map((a) => [
              a.month,
              a.totalRecords,
              a.present,
              a.late,
              a.avgWorkingHours,
            ])
          ),
        };
      case 'leave':
        return {
          filename: 'worksphere-leave-trends.csv',
          csv: toCsv(
            ['Leave Type', 'Status', 'Requests', 'Total Days'],
            overview.leaveTrends.map((l) => [
              l.leaveType,
              l.status,
              l.requests,
              l.totalDays,
            ])
          ),
        };
      case 'projects':
        return {
          filename: 'worksphere-project-progress.csv',
          csv: toCsv(
            ['Status', 'Project Count', 'Avg Progress (%)'],
            overview.projectStats.map((p) => [p.status, p.count, p.avgProgress])
          ),
        };
      case 'tasks':
        return {
          filename: 'worksphere-task-completion.csv',
          csv: toCsv(
            ['Task Status', 'Count'],
            overview.taskStats.map((t) => [t.status, t.count])
          ),
        };
    }
  }
}

export const reportService = new ReportService();
