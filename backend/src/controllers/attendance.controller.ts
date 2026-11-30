import { Request, Response } from 'express';
import { attendanceService } from '../services/attendance.service.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { parsePaginationQuery } from '../utils/pagination.js';

const getMeta = (req: Request) => ({
  ipAddress: req.ip,
  userAgent: req.get('user-agent'),
});

export const checkIn = asyncHandler(async (req: Request, res: Response) => {
  const record = await attendanceService.checkIn(
    req.user!,
    req.body?.notes,
    getMeta(req)
  );
  res.status(201).json(ApiResponse.success(record, 'Checked in successfully'));
});

export const checkOut = asyncHandler(async (req: Request, res: Response) => {
  const record = await attendanceService.checkOut(
    req.user!,
    { notes: req.body?.notes, eod: req.body?.eod },
    getMeta(req)
  );
  res.status(200).json(ApiResponse.success(record, 'Checked out successfully'));
});

export const getTodayAttendance = asyncHandler(async (req: Request, res: Response) => {
  const record = await attendanceService.getTodayStatus(req.user!);
  res.status(200).json(ApiResponse.success(record, "Today's attendance fetched"));
});

export const listAttendance = asyncHandler(async (req: Request, res: Response) => {
  const pagination = parsePaginationQuery(
    req.query as Record<string, unknown>,
    ['dateKey', 'checkInAt', 'workingMinutes', 'status', 'createdAt'],
    'dateKey'
  );
  const query = req.query as Record<string, string | undefined>;
  const result = await attendanceService.listAttendance(req.user!, pagination, {
    employeeId: query.employeeId,
    dateKey: query.dateKey,
    dateFrom: query.dateFrom,
    dateTo: query.dateTo,
    month: query.month,
    status: query.status,
  });
  res.status(200).json(ApiResponse.paginated(result, 'Attendance history fetched'));
});
