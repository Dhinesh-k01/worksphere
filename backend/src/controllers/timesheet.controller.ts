import { Request, Response } from 'express';
import { timesheetService } from '../services/timesheet.service.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { parsePaginationQuery } from '../utils/pagination.js';

const getMeta = (req: Request) => ({
  ipAddress: req.ip,
  userAgent: req.get('user-agent'),
});

export const listTimesheets = asyncHandler(async (req: Request, res: Response) => {
  const pagination = parsePaginationQuery(
    req.query as Record<string, unknown>,
    ['periodStart', 'periodEnd', 'totalMinutes', 'status', 'createdAt'],
    'periodStart'
  );
  const q = req.query as Record<string, string | undefined>;
  const result = await timesheetService.listTimesheets(req.user!, pagination, {
    scope: q.scope === 'team' ? 'team' : 'mine',
    periodType: q.periodType,
    status: q.status,
    employeeId: q.employeeId,
  });
  res.status(200).json(ApiResponse.paginated(result, 'Timesheets fetched'));
});

export const getTimesheetById = asyncHandler(async (req: Request, res: Response) => {
  const ts = await timesheetService.getTimesheetById(req.params.id as string, req.user!);
  res.status(200).json(ApiResponse.success(ts, 'Timesheet details fetched'));
});

export const generateTimesheet = asyncHandler(async (req: Request, res: Response) => {
  const ts = await timesheetService.generateOrRefreshDraft(req.body, req.user!, getMeta(req));
  res.status(200).json(ApiResponse.success(ts, 'Timesheet generated'));
});

export const submitTimesheet = asyncHandler(async (req: Request, res: Response) => {
  const ts = await timesheetService.submitTimesheet(
    req.params.id as string,
    req.body.notes,
    req.user!,
    getMeta(req)
  );
  res.status(200).json(ApiResponse.success(ts, 'Timesheet submitted for approval'));
});

export const reviewTimesheet = asyncHandler(async (req: Request, res: Response) => {
  const ts = await timesheetService.reviewTimesheet(
    req.params.id as string,
    req.body.status,
    req.body.comment,
    req.user!,
    getMeta(req)
  );
  res.status(200).json(ApiResponse.success(ts, `Timesheet ${req.body.status}`));
});

export const reopenTimesheet = asyncHandler(async (req: Request, res: Response) => {
  const ts = await timesheetService.reopenApprovedTimesheet(
    req.params.id as string,
    req.body.reason,
    req.user!,
    getMeta(req)
  );
  res.status(200).json(ApiResponse.success(ts, 'Approved timesheet reopened for adjustment'));
});
