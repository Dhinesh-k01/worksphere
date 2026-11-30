import { auditLogRepository } from '../repositories/auditLog.repository.js';
import { PaginationOptions } from '../types/pagination.types.js';

export class AuditLogService {
  async listAuditLogs(
    pagination: PaginationOptions,
    filters: {
      action?: string;
      entityType?: string;
      startDate?: string;
      endDate?: string;
    }
  ) {
    const query: Record<string, unknown> = {};
    if (filters.action) {
      query.action = { $regex: filters.action, $options: 'i' };
    }
    if (filters.entityType) {
      query.entityType = filters.entityType;
    }
    if (filters.startDate || filters.endDate) {
      const dateRange: Record<string, Date> = {};
      if (filters.startDate) dateRange.$gte = new Date(filters.startDate);
      if (filters.endDate) dateRange.$lte = new Date(filters.endDate);
      query.createdAt = dateRange;
    }
    if (pagination.search) {
      query.$or = [
        { action: { $regex: pagination.search, $options: 'i' } },
        { entityType: { $regex: pagination.search, $options: 'i' } },
      ];
    }

    return auditLogRepository.findPaginatedWithActor(query, pagination);
  }
}

export const auditLogService = new AuditLogService();
