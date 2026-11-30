import { Request, Response } from 'express';
import { dispatchEodReport } from '../jobs/dispatcher.js';
import { eodService } from '../services/eod.service.js';
import { settingsService } from '../services/settings.service.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { parsePaginationQuery } from '../utils/pagination.js';

export const listEodReports = asyncHandler(async (req: Request, res: Response) => {
  const pagination = parsePaginationQuery(
    req.query as Record<string, unknown>,
    ['dateKey', 'createdAt', 'status'],
    'dateKey'
  );
  const q = req.query as Record<string, string | undefined>;
  const result = await eodService.list(req.user!, pagination, {
    scope: q.scope as 'mine' | 'team' | undefined,
    dateFrom: q.dateFrom,
    dateTo: q.dateTo,
    status: q.status,
    projectId: q.projectId,
    employeeId: q.employeeId,
  });
  res.status(200).json(ApiResponse.paginated(result, 'EOD reports fetched'));
});

export const getEodReport = asyncHandler(async (req: Request, res: Response) => {
  const report = await eodService.getById(req.user!, req.params.id as string);
  res.status(200).json(ApiResponse.success(report, 'EOD report fetched'));
});

export const getEodPreview = asyncHandler(async (req: Request, res: Response) => {
  const preview = await eodService.preview(req.user!);
  res.status(200).json(ApiResponse.success(preview, 'EOD preview generated'));
});

export const retryEodReport = asyncHandler(async (req: Request, res: Response) => {
  const report = await eodService.markForRetry(req.user!, req.params.id as string);
  await dispatchEodReport(String(report._id), Date.now());
  res.status(202).json(ApiResponse.success({ _id: report._id }, 'EOD report re-queued'));
});

export const getAttendanceSettings = asyncHandler(async (_req: Request, res: Response) => {
  const settings = await settingsService.getPublicAttendanceSettings();
  res.status(200).json(ApiResponse.success(settings, 'Attendance settings fetched'));
});

export const updateAttendanceSettings = asyncHandler(async (req: Request, res: Response) => {
  const settings = await settingsService.updateAttendanceSettings(req.body, req.user!.userId, {
    ipAddress: req.ip,
    userAgent: req.get('user-agent'),
  });
  res.status(200).json(ApiResponse.success(settings, 'Attendance settings updated'));
});
