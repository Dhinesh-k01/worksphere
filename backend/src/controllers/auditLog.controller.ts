import { Request, Response } from 'express';
import { auditLogService } from '../services/auditLog.service.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { parsePaginationQuery } from '../utils/pagination.js';

export const listAuditLogs = asyncHandler(async (req: Request, res: Response) => {
  const pagination = parsePaginationQuery(
    req.query as Record<string, unknown>,
    ['createdAt', 'action', 'entityType'],
    'createdAt'
  );
  const query = req.query as Record<string, string | undefined>;
  const result = await auditLogService.listAuditLogs(pagination, {
    action: query.action,
    entityType: query.entityType,
    startDate: query.startDate,
    endDate: query.endDate,
  });
  res.status(200).json(ApiResponse.paginated(result, 'Audit logs fetched'));
});
