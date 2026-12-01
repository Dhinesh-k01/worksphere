import { Request, Response } from 'express';
import { timeTrackingService } from '../services/timeTracking.service.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { parsePaginationQuery } from '../utils/pagination.js';

const getMeta = (req: Request) => ({
  ipAddress: req.ip,
  userAgent: req.get('user-agent'),
});

export const getActiveTimer = asyncHandler(async (req: Request, res: Response) => {
  const timer = await timeTrackingService.getActiveTimer(req.user!);
  res.status(200).json(ApiResponse.success(timer, 'Active timer fetched'));
});

export const startTimer = asyncHandler(async (req: Request, res: Response) => {
  const timer = await timeTrackingService.startTimer(req.body, req.user!, getMeta(req));
  res.status(201).json(ApiResponse.success(timer, 'Timer started'));
});

export const pauseTimer = asyncHandler(async (req: Request, res: Response) => {
  const timer = await timeTrackingService.pauseTimer(req.user!);
  res.status(200).json(ApiResponse.success(timer, 'Timer paused'));
});

export const resumeTimer = asyncHandler(async (req: Request, res: Response) => {
  const timer = await timeTrackingService.resumeTimer(req.user!);
  res.status(200).json(ApiResponse.success(timer, 'Timer resumed'));
});

export const stopTimer = asyncHandler(async (req: Request, res: Response) => {
  const entry = await timeTrackingService.stopTimer(req.body, req.user!, getMeta(req));
  res.status(200).json(ApiResponse.success(entry, 'Timer stopped and time entry saved'));
});

export const listTimeEntries = asyncHandler(async (req: Request, res: Response) => {
  const pagination = parsePaginationQuery(
    req.query as Record<string, unknown>,
    ['startTime', 'durationMinutes', 'dateKey', 'approvalStatus', 'createdAt'],
    'startTime'
  );
  const q = req.query as Record<string, string | undefined>;
  const result = await timeTrackingService.listEntries(req.user!, pagination, {
    scope: q.scope === 'team' ? 'team' : 'mine',
    employeeId: q.employeeId,
    projectId: q.projectId,
    taskId: q.taskId,
    billable: q.billable === 'true' ? true : q.billable === 'false' ? false : undefined,
    approvalStatus: q.approvalStatus,
    dateFrom: q.dateFrom,
    dateTo: q.dateTo,
  });
  res.status(200).json(ApiResponse.paginated(result, 'Time entries fetched'));
});

export const getTimeSummary = asyncHandler(async (req: Request, res: Response) => {
  const scope = req.query.scope === 'team' ? 'team' : 'mine';
  const summary = await timeTrackingService.getSummary(req.user!, scope);
  res.status(200).json(ApiResponse.success(summary, 'Time summary fetched'));
});

export const createManualTimeEntry = asyncHandler(async (req: Request, res: Response) => {
  const entry = await timeTrackingService.createManualEntry(req.body, req.user!, getMeta(req));
  res.status(201).json(ApiResponse.success(entry, 'Manual time entry created'));
});

export const updateTimeEntry = asyncHandler(async (req: Request, res: Response) => {
  const entry = await timeTrackingService.updateEntry(
    req.params.id as string,
    req.body,
    req.user!,
    getMeta(req)
  );
  res.status(200).json(ApiResponse.success(entry, 'Time entry updated'));
});

export const reviewTimeEntry = asyncHandler(async (req: Request, res: Response) => {
  const entry = await timeTrackingService.reviewEntry(
    req.params.id as string,
    req.body.status,
    req.body.reason,
    req.user!,
    getMeta(req)
  );
  res.status(200).json(ApiResponse.success(entry, `Time entry ${req.body.status}`));
});
