import { Request, Response } from 'express';
import { Types } from 'mongoose';
import { EmployeeLeaveBalance, HolidayType } from '../models/index.js';
import { attendanceMasterService } from '../services/attendanceMaster.service.js';
import { celebrationsService } from '../services/celebrations.service.js';
import { hrConfigService } from '../services/hrConfig.service.js';
import { leaveAccrualService } from '../services/leaveAccrual.service.js';
import { serializeBalance } from '../services/leave.service.js';
import { settingsService } from '../services/settings.service.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const getMeta = (req: Request) => ({
  ipAddress: req.ip,
  userAgent: req.get('user-agent'),
});

export const getHrOverview = asyncHandler(async (_req: Request, res: Response) => {
  const data = await hrConfigService.getOverview();
  res.status(200).json(ApiResponse.success(data, 'HR configuration overview fetched'));
});

export const listLeavePolicies = asyncHandler(async (_req: Request, res: Response) => {
  const items = await hrConfigService.listLeavePolicies();
  res.status(200).json(ApiResponse.success(items, 'Leave policies fetched'));
});

export const createLeavePolicy = asyncHandler(async (req: Request, res: Response) => {
  const created = await hrConfigService.createLeavePolicy(
    req.body,
    req.user!.userId,
    req.body.reason
  );
  res.status(201).json(ApiResponse.success(created, 'Leave policy created'));
});

export const updateLeavePolicy = asyncHandler(async (req: Request, res: Response) => {
  const updated = await hrConfigService.updateLeavePolicy(
    req.params.id as string,
    req.body,
    req.user!.userId,
    req.body.reason
  );
  res.status(200).json(ApiResponse.success(updated, 'Leave policy updated'));
});

export const previewLeaveAllocation = asyncHandler(async (req: Request, res: Response) => {
  const preview = hrConfigService.previewLeaveAllocation(req.body);
  res.status(200).json(ApiResponse.success(preview, 'Leave allocation preview generated'));
});

export const runMonthlyAccrual = asyncHandler(async (req: Request, res: Response) => {
  const result = await leaveAccrualService.runAccrual({
    ...req.body,
    actorUserId: req.user!.userId,
  });
  res.status(200).json(ApiResponse.success(result, 'Leave accrual processed'));
});

export const listBalanceTransactions = asyncHandler(async (req: Request, res: Response) => {
  const q = req.query as Record<string, string | undefined>;
  const result = await leaveAccrualService.listTransactions({
    employeeId: q.employeeId,
    leaveTypeId: q.leaveTypeId,
    year: q.year ? Number(q.year) : undefined,
    page: q.page ? Number(q.page) : 1,
    limit: q.limit ? Number(q.limit) : 25,
  });
  res.status(200).json(ApiResponse.paginated(result, 'Leave balance transactions fetched'));
});

export const listHolidays = asyncHandler(async (req: Request, res: Response) => {
  const q = req.query as Record<string, string | undefined>;
  const items = await hrConfigService.listHolidays({
    year: q.year ? Number(q.year) : undefined,
    month: q.month ? Number(q.month) : undefined,
    type: q.type as HolidayType | undefined,
    search: q.search,
  });
  res.status(200).json(ApiResponse.success(items, 'Holidays fetched'));
});

export const createHoliday = asyncHandler(async (req: Request, res: Response) => {
  const created = await hrConfigService.createHoliday(req.body, req.user!.userId);
  res.status(201).json(ApiResponse.success(created, 'Holiday created'));
});

export const updateHoliday = asyncHandler(async (req: Request, res: Response) => {
  const updated = await hrConfigService.updateHoliday(
    req.params.id as string,
    req.body,
    req.user!.userId
  );
  res.status(200).json(ApiResponse.success(updated, 'Holiday updated'));
});

export const deleteHoliday = asyncHandler(async (req: Request, res: Response) => {
  const result = await hrConfigService.deleteHoliday(req.params.id as string, req.user!.userId);
  res.status(200).json(ApiResponse.success(result, 'Holiday deleted'));
});

export const importHolidays = asyncHandler(async (req: Request, res: Response) => {
  const result = await hrConfigService.importHolidays(req.body.items, req.user!.userId);
  res.status(200).json(ApiResponse.success(result, 'Holidays imported'));
});

export const getWorkingDaysSchedule = asyncHandler(async (_req: Request, res: Response) => {
  const days = await settingsService.getWorkingDaysSchedule();
  res.status(200).json(ApiResponse.success(days, 'Working days schedule fetched'));
});

export const updateWorkingDaysSchedule = asyncHandler(async (req: Request, res: Response) => {
  const days = await settingsService.updateWorkingDaysSchedule(
    req.body.days,
    req.user!.userId,
    req.body.reason
  );
  res.status(200).json(ApiResponse.success(days, 'Working days schedule updated'));
});

export const getLeaveYearSettings = asyncHandler(async (_req: Request, res: Response) => {
  const settings = await settingsService.getLeaveYearSettings();
  res.status(200).json(ApiResponse.success(settings, 'Leave year settings fetched'));
});

export const updateLeaveYearSettings = asyncHandler(async (req: Request, res: Response) => {
  const { reason, ...patch } = req.body;
  const settings = await settingsService.updateLeaveYearSettings(
    patch,
    req.user!.userId,
    reason
  );
  res.status(200).json(ApiResponse.success(settings, 'Leave year settings updated'));
});

export const getAttendancePolicy = asyncHandler(async (_req: Request, res: Response) => {
  const settings = await settingsService.getPublicAttendanceSettings();
  res.status(200).json(ApiResponse.success(settings, 'Attendance policy fetched'));
});

export const updateAttendancePolicy = asyncHandler(async (req: Request, res: Response) => {
  const settings = await settingsService.updateAttendanceSettings(
    req.body,
    req.user!.userId,
    getMeta(req)
  );
  res.status(200).json(ApiResponse.success(settings, 'Attendance policy updated'));
});

export const listConfigHistory = asyncHandler(async (req: Request, res: Response) => {
  const q = req.query as Record<string, string | undefined>;
  const result = await hrConfigService.listConfigHistory({
    configType: q.configType,
    page: q.page ? Number(q.page) : 1,
    limit: q.limit ? Number(q.limit) : 25,
  });
  res.status(200).json(ApiResponse.paginated(result, 'Configuration history fetched'));
});

export const getAttendanceMaster = asyncHandler(async (req: Request, res: Response) => {
  const q = res.locals.validatedQuery as {
    year: number;
    month: number;
    search?: string;
    employeeCode?: string;
    departmentId?: string;
    designation?: string;
    status?: string;
    page?: number;
    limit?: number;
  };
  const result = await attendanceMasterService.getMonthlySummary(q);
  res.status(200).json(ApiResponse.success(result, 'Attendance Master fetched'));
});

export const getAttendanceMasterEmployeeDaily = asyncHandler(async (req: Request, res: Response) => {
  const q = req.query as Record<string, string | undefined>;
  const year = q.year ? Number(q.year) : new Date().getUTCFullYear();
  const month = q.month ? Number(q.month) : new Date().getUTCMonth() + 1;
  const result = await attendanceMasterService.getEmployeeDailyDetails(
    req.params.employeeId as string,
    year,
    month
  );
  res.status(200).json(ApiResponse.success(result, 'Employee daily attendance fetched'));
});

export const exportAttendanceMasterCsv = asyncHandler(async (req: Request, res: Response) => {
  const q = res.locals.validatedQuery as {
    year: number;
    month: number;
    search?: string;
    employeeCode?: string;
    departmentId?: string;
    designation?: string;
    status?: string;
  };
  const csv = await attendanceMasterService.exportMonthlySummaryCsv(q);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="attendance-master-${q.year}-${String(q.month).padStart(2, '0')}.csv"`
  );
  res.status(200).send(csv);
});

export const getEmployeeProfileHrSummary = asyncHandler(async (req: Request, res: Response) => {
  const employeeId = req.params.employeeId as string;
  const now = new Date();
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth() + 1;

  const [balances, monthly] = await Promise.all([
    EmployeeLeaveBalance.find({ employeeId: new Types.ObjectId(employeeId), year })
      .populate({
        path: 'leaveTypeId',
        select: 'name code isPaid defaultDaysPerYear unit carryForwardLimit allowNegativeBalance isActive',
      })
      .lean(),
    attendanceMasterService.getMonthlySummary({
      year,
      month,
      page: 1,
      limit: 1000,
    }),
  ]);

  const empSummary = monthly.items.find((i) => i.employeeId === employeeId) ?? null;

  res.status(200).json(
    ApiResponse.success(
      {
        year,
        month,
        leaveBalances: balances.map((b) => serializeBalance(b as never)),
        attendanceSummary: empSummary,
      },
      'Employee HR summary fetched'
    )
  );
});

export const getCelebrations = asyncHandler(async (req: Request, res: Response) => {
  const month = req.query.month ? Number(req.query.month) : undefined;
  const upcomingDays = req.query.upcomingDays ? Number(req.query.upcomingDays) : undefined;
  const data = await celebrationsService.getCelebrations({ month, upcomingDays });
  res.status(200).json(ApiResponse.success(data, 'Celebrations fetched'));
});
