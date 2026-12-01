import { Employee, IEmployee } from '../models/index.js';
import { PaginatedResult, PaginationOptions } from '../types/pagination.types.js';
import { BaseRepository } from './base.repository.js';

export class EmployeeRepository extends BaseRepository<IEmployee> {
  constructor() {
    super(Employee);
  }

  async findPaginatedWithRelations(
    filter: Record<string, unknown>,
    pagination: PaginationOptions
  ): Promise<PaginatedResult<Record<string, unknown>>> {
    return this.findPaginated(filter, pagination, {
      populate: [
        { path: 'departmentId', select: 'name code' },
        { path: 'reportingManagerId', select: 'firstName lastName employeeCode' },
        { path: 'userId', select: 'status isActive inviteExpiresAt inviteUsedAt' },
      ],
    });
  }

  async findByIdWithRelations(id: string) {
    return this.findById(id, {
      populate: [
        { path: 'departmentId', select: 'name code description' },
        { path: 'reportingManagerId', select: 'firstName lastName employeeCode email designation' },
        { path: 'userId', select: 'status isActive inviteExpiresAt inviteUsedAt' },
      ],
    });
  }
}

export const employeeRepository = new EmployeeRepository();
