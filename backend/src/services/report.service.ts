import {
  Attendance,
  Client,
  Department,
  Employee,
  LeaveRequest,
  Meeting,
  Project,
  ProjectAssignment,
  ProjectDocument,
  Reimbursement,
  Task,
  Ticket,
  TimeEntry,
  Timesheet,
} from '../models/index.js';

export const computeUtilizationPct = (
  totalMinutes: number,
  capacityHours: number
): number => {
  if (capacityHours <= 0) return 0;
  return Number((((totalMinutes / 60) / capacityHours) * 100).toFixed(1));
};

export const computeSlaComplianceRate = (
  totalTickets: number,
  breachedCount: number
): number => {
  if (totalTickets <= 0) return 100;
  const compliant = Math.max(0, totalTickets - breachedCount);
  return Number(((compliant / totalTickets) * 100).toFixed(1));
};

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

  async getEnterpriseAnalytics(filters: ReportFilters) {
    const timeMatch = buildDateRangeMatch('workDate', filters);
    const createdMatch = buildDateRangeMatch('createdAt', filters);
    const expenseMatch = buildDateRangeMatch('expenseDate', filters);

    const [
      timeSummary,
      projectHours,
      timesheetStats,
      assignmentStats,
      ticketSummary,
      ticketsByPriority,
      reimbursementStats,
      reimbursementByCategory,
      activeClients,
      onboardingClients,
      meetingsStats,
      sharedClientDocs,
    ] = await Promise.all([
      TimeEntry.aggregate([
        { $match: timeMatch },
        {
          $group: {
            _id: null,
            totalMinutes: { $sum: '$durationMinutes' },
            billableMinutes: {
              $sum: { $cond: ['$isBillable', '$durationMinutes', 0] },
            },
            entryCount: { $sum: 1 },
          },
        },
      ]),
      TimeEntry.aggregate([
        { $match: timeMatch },
        {
          $group: {
            _id: '$projectId',
            totalMinutes: { $sum: '$durationMinutes' },
            billableMinutes: {
              $sum: { $cond: ['$isBillable', '$durationMinutes', 0] },
            },
          },
        },
        { $sort: { totalMinutes: -1 } },
        { $limit: 8 },
        {
          $lookup: {
            from: 'projects',
            localField: '_id',
            foreignField: '_id',
            as: 'project',
          },
        },
        { $unwind: { path: '$project', preserveNullAndEmptyArrays: true } },
        {
          $project: {
            _id: 0,
            projectName: { $ifNull: ['$project.name', 'Unassigned'] },
            totalHours: { $round: [{ $divide: ['$totalMinutes', 60] }, 1] },
            billableHours: { $round: [{ $divide: ['$billableMinutes', 60] }, 1] },
          },
        },
      ]),
      Timesheet.aggregate([
        { $match: createdMatch },
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 },
            totalMinutes: { $sum: '$totalMinutes' },
          },
        },
        {
          $project: {
            _id: 0,
            status: '$_id',
            count: 1,
            totalHours: { $round: [{ $divide: ['$totalMinutes', 60] }, 1] },
          },
        },
      ]),
      ProjectAssignment.aggregate([
        { $match: { status: 'active' } },
        {
          $group: {
            _id: null,
            activeAssignments: { $sum: 1 },
            avgAllocationPct: { $avg: '$allocationPercentage' },
          },
        },
        {
          $project: {
            _id: 0,
            activeAssignments: 1,
            avgAllocationPct: { $round: ['$avgAllocationPct', 1] },
          },
        },
      ]),
      Ticket.aggregate([
        { $match: createdMatch },
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 },
            breached: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $ne: ['$slaDueAt', null] },
                      { $not: [{ $in: ['$status', ['resolved', 'closed']] }] },
                      { $lt: ['$slaDueAt', new Date()] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
          },
        },
      ]),
      Ticket.aggregate([
        { $match: createdMatch },
        { $group: { _id: '$priority', count: { $sum: 1 } } },
        { $project: { _id: 0, priority: '$_id', count: 1 } },
      ]),
      Reimbursement.aggregate([
        { $match: expenseMatch },
        {
          $group: {
            _id: '$status',
            amount: { $sum: '$amount' },
            count: { $sum: 1 },
          },
        },
        { $project: { _id: 0, status: '$_id', amount: 1, count: 1 } },
      ]),
      Reimbursement.aggregate([
        { $match: expenseMatch },
        {
          $group: {
            _id: '$category',
            amount: { $sum: '$amount' },
            count: { $sum: 1 },
          },
        },
        { $sort: { amount: -1 } },
        { $project: { _id: 0, category: '$_id', amount: 1, count: 1 } },
      ]),
      Client.countDocuments({ status: 'active' }),
      Client.countDocuments({ status: 'onboarding' }),
      Meeting.aggregate([
        { $match: createdMatch },
        { $group: { _id: '$status', count: { $sum: 1 } } },
        { $project: { _id: 0, status: '$_id', count: 1 } },
      ]),
      ProjectDocument.countDocuments({ clientVisible: true, isArchived: false }),
    ]);

    const tSum = timeSummary[0] || { totalMinutes: 0, billableMinutes: 0, entryCount: 0 };
    const totalHours = Number((tSum.totalMinutes / 60).toFixed(1));
    const billableHours = Number((tSum.billableMinutes / 60).toFixed(1));

    const totalTickets = ticketSummary.reduce((acc, r) => acc + r.count, 0);
    const breachedTickets = ticketSummary.reduce((acc, r) => acc + r.breached, 0);
    const openTickets = ticketSummary
      .filter((r) => !['resolved', 'closed'].includes(r._id))
      .reduce((acc, r) => acc + r.count, 0);

    return {
      timeAndResources: {
        totalHours,
        billableHours,
        nonBillableHours: Number(Math.max(0, totalHours - billableHours).toFixed(1)),
        billableRatioPct: totalHours > 0 ? Number(((billableHours / totalHours) * 100).toFixed(1)) : 0,
        entryCount: tSum.entryCount,
        activeAssignments: assignmentStats[0]?.activeAssignments ?? 0,
        avgAllocationPct: assignmentStats[0]?.avgAllocationPct ?? 0,
        projectHours,
        timesheetStats,
      },
      ticketing: {
        totalTickets,
        openTickets,
        breachedTickets,
        slaComplianceRate: computeSlaComplianceRate(totalTickets, breachedTickets),
        byStatus: ticketSummary.map((r) => ({ status: r._id, count: r.count })),
        byPriority: ticketsByPriority,
      },
      finance: {
        byStatus: reimbursementStats,
        byCategory: reimbursementByCategory,
      },
      clientsAndMeetings: {
        activeClients,
        onboardingClients,
        sharedClientDocs,
        meetingsByStatus: meetingsStats,
      },
    };
  }

  async exportCsv(
    type:
      | 'employees'
      | 'attendance'
      | 'leave'
      | 'projects'
      | 'tasks'
      | 'departments'
      | 'time_entries'
      | 'tickets'
      | 'reimbursements',
    filters: ReportFilters
  ): Promise<{ filename: string; csv: string }> {
    if (type === 'time_entries' || type === 'tickets' || type === 'reimbursements') {
      const enterprise = await this.getEnterpriseAnalytics(filters);
      if (type === 'time_entries') {
        return {
          filename: 'worksphere-time-entries-by-project.csv',
          csv: toCsv(
            ['Project', 'Total Hours', 'Billable Hours'],
            enterprise.timeAndResources.projectHours.map((p) => [
              p.projectName,
              p.totalHours,
              p.billableHours,
            ])
          ),
        };
      }
      if (type === 'tickets') {
        return {
          filename: 'worksphere-tickets-summary.csv',
          csv: toCsv(
            ['Status', 'Ticket Count'],
            enterprise.ticketing.byStatus.map((t) => [t.status, t.count])
          ),
        };
      }
      return {
        filename: 'worksphere-reimbursements-by-category.csv',
        csv: toCsv(
          ['Category', 'Claim Count', 'Total Amount'],
          enterprise.finance.byCategory.map((r) => [r.category, r.count, r.amount])
        ),
      };
    }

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
