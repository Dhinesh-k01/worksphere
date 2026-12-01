import { Request, Response } from 'express';
import { ReimbursementCategory, ReimbursementStatus } from '../models/Reimbursement.model.js';
import { reimbursementService } from '../services/reimbursement.service.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { parsePaginationQuery } from '../utils/pagination.js';

const getMeta = (req: Request) => ({
  ipAddress: req.ip,
  userAgent: req.get('user-agent'),
});

export const listReimbursements = asyncHandler(async (req: Request, res: Response) => {
  const pagination = parsePaginationQuery(
    req.query as Record<string, unknown>,
    ['expenseDate', 'amount', 'status', 'createdAt'],
    'createdAt'
  );
  const q = req.query as Record<string, string | undefined>;
  const result = await reimbursementService.list(req.user!, pagination, {
    scope: q.scope === 'team' ? 'team' : 'mine',
    status: q.status as ReimbursementStatus | undefined,
    category: q.category as ReimbursementCategory | undefined,
    projectId: q.projectId,
    employeeId: q.employeeId,
  });
  res.status(200).json(ApiResponse.paginated(result, 'Reimbursements fetched'));
});

export const getReimbursementSummary = asyncHandler(async (req: Request, res: Response) => {
  const scope = req.query.scope === 'team' ? 'team' : 'mine';
  const data = await reimbursementService.getSummary(req.user!, scope);
  res.status(200).json(ApiResponse.success(data, 'Reimbursement summary fetched'));
});

export const createReimbursement = asyncHandler(async (req: Request, res: Response) => {
  const doc = await reimbursementService.create(req.body, req.user!, getMeta(req));
  res.status(201).json(ApiResponse.success(doc, 'Reimbursement created'));
});

export const submitReimbursement = asyncHandler(async (req: Request, res: Response) => {
  const doc = await reimbursementService.submit(req.params.id as string, req.user!, getMeta(req));
  res.status(200).json(ApiResponse.success(doc, 'Reimbursement submitted for approval'));
});

export const reviewReimbursement = asyncHandler(async (req: Request, res: Response) => {
  const doc = await reimbursementService.review(
    req.params.id as string,
    req.body.status,
    req.body.comment,
    req.user!,
    getMeta(req)
  );
  res.status(200).json(ApiResponse.success(doc, `Reimbursement ${req.body.status}`));
});

export const payReimbursement = asyncHandler(async (req: Request, res: Response) => {
  const doc = await reimbursementService.markPaid(
    req.params.id as string,
    req.body.paymentReference,
    req.user!,
    getMeta(req)
  );
  res.status(200).json(ApiResponse.success(doc, 'Reimbursement marked as paid'));
});
