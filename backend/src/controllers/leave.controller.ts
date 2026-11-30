import { Request, Response } from 'express';
import { leaveService } from '../services/leave.service.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { parsePaginationQuery } from '../utils/pagination.js';

const getMeta = (req: Request) => ({
  ipAddress: req.ip,
  userAgent: req.get('user-agent'),
});

const currentYear = () => new Date().getUTCFullYear();

export const getMyLeaveBalances = asyncHandler(async (req: Request, res: Response) => {
  const year = req.query.year ? Number(req.query.year) : currentYear();
  const balances = await leaveService.getMyBalances(req.user!, year);
  res.status(200).json(ApiResponse.success(balances, 'Leave balances fetched'));
});

export const listLeaveRequests = asyncHandler(async (req: Request, res: Response) => {
  const pagination = parsePaginationQuery(
    req.query as Record<string, unknown>,
    ['startDate', 'status', 'createdAt'],
    'createdAt'
  );
  const query = req.query as Record<string, string | undefined>;
  const result = await leaveService.listLeaveRequests(req.user!, pagination, {
    employeeId: query.employeeId,
    leaveTypeId: query.leaveTypeId,
    status: query.status,
    dateFrom: query.dateFrom,
    dateTo: query.dateTo,
    year: query.year ? Number(query.year) : undefined,
  });
  res.status(200).json(ApiResponse.paginated(result, 'Leave requests fetched'));
});

export const submitLeaveRequest = asyncHandler(async (req: Request, res: Response) => {
  const created = await leaveService.submitLeaveRequest(
    req.user!,
    req.body,
    getMeta(req)
  );
  res
    .status(201)
    .json(ApiResponse.success(created, 'Leave request submitted successfully'));
});

export const approveLeaveRequest = asyncHandler(async (req: Request, res: Response) => {
  const updated = await leaveService.reviewLeaveRequest(
    req.params.id as string,
    'approved',
    req.user!,
    req.body?.comment,
    getMeta(req)
  );
  res.status(200).json(ApiResponse.success(updated, 'Leave request approved'));
});

export const rejectLeaveRequest = asyncHandler(async (req: Request, res: Response) => {
  const updated = await leaveService.reviewLeaveRequest(
    req.params.id as string,
    'rejected',
    req.user!,
    req.body?.comment,
    getMeta(req)
  );
  res.status(200).json(ApiResponse.success(updated, 'Leave request rejected'));
});

export const cancelLeaveRequest = asyncHandler(async (req: Request, res: Response) => {
  const updated = await leaveService.cancelLeaveRequest(
    req.params.id as string,
    req.user!,
    req.body?.reason,
    getMeta(req)
  );
  res.status(200).json(ApiResponse.success(updated, 'Leave request cancelled'));
});

export const getEmployeeLeaveBalances = asyncHandler(async (req: Request, res: Response) => {
  const year = req.query.year ? Number(req.query.year) : currentYear();
  const balances = await leaveService.getEmployeeBalances(
    req.user!,
    req.params.employeeId as string,
    year
  );
  res.status(200).json(ApiResponse.success(balances, 'Employee leave balances fetched'));
});

export const getEmployeeLeaveHistory = asyncHandler(async (req: Request, res: Response) => {
  const pagination = parsePaginationQuery(
    req.query as Record<string, unknown>,
    ['startDate', 'status', 'createdAt'],
    'startDate'
  );
  const query = req.query as Record<string, string | undefined>;
  const result = await leaveService.getEmployeeLeaveHistory(
    req.user!,
    req.params.employeeId as string,
    pagination,
    {
      year: query.year ? Number(query.year) : undefined,
      leaveTypeId: query.leaveTypeId,
      status: query.status,
    }
  );
  res.status(200).json(ApiResponse.paginated(result, 'Employee leave history fetched'));
});

export const adjustLeaveBalance = asyncHandler(async (req: Request, res: Response) => {
  const balance = await leaveService.adjustBalance(
    req.params.id as string,
    req.body,
    req.user!,
    getMeta(req)
  );
  res.status(200).json(ApiResponse.success(balance, 'Leave balance adjusted'));
});

export const getLeaveBalanceTransactions = asyncHandler(async (req: Request, res: Response) => {
  const items = await leaveService.getBalanceTransactions(req.user!, req.params.id as string);
  res.status(200).json(ApiResponse.success(items, 'Leave balance ledger fetched'));
});
