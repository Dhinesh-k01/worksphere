import { ILeaveRequest, LeaveRequest } from '../models/index.js';
import { PaginatedResult, PaginationOptions } from '../types/pagination.types.js';
import { BaseRepository } from './base.repository.js';

export class LeaveRequestRepository extends BaseRepository<ILeaveRequest> {
  constructor() {
    super(LeaveRequest);
  }

  async findPaginatedWithRelations(
    filter: Record<string, unknown>,
    pagination: PaginationOptions
  ): Promise<PaginatedResult<Record<string, unknown>>> {
    return this.findPaginated(filter, pagination, {
      populate: [
        { path: 'employeeId', select: 'firstName lastName employeeCode designation' },
        { path: 'leaveTypeId', select: 'name code isPaid' },
        { path: 'reviewerId', select: 'firstName lastName employeeCode' },
      ],
    });
  }
}

export const leaveRequestRepository = new LeaveRequestRepository();
