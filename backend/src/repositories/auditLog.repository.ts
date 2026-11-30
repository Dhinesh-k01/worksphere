import { AuditLog, IAuditLog } from '../models/index.js';
import { PaginatedResult, PaginationOptions } from '../types/pagination.types.js';
import { BaseRepository } from './base.repository.js';

export class AuditLogRepository extends BaseRepository<IAuditLog> {
  constructor() {
    super(AuditLog);
  }

  async findPaginatedWithActor(
    filter: Record<string, unknown>,
    pagination: PaginationOptions
  ): Promise<PaginatedResult<Record<string, unknown>>> {
    return this.findPaginated(filter, pagination, {
      populate: {
        path: 'actorUserId',
        select: 'firstName lastName email',
      },
    });
  }
}

export const auditLogRepository = new AuditLogRepository();
