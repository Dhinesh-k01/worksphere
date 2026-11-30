import { Department, IDepartment } from '../models/index.js';
import { PaginatedResult, PaginationOptions } from '../types/pagination.types.js';
import { BaseRepository } from './base.repository.js';

export class DepartmentRepository extends BaseRepository<IDepartment> {
  constructor() {
    super(Department);
  }

  async findPaginatedWithManager(
    filter: Record<string, unknown>,
    pagination: PaginationOptions
  ): Promise<PaginatedResult<Record<string, unknown>>> {
    return this.findPaginated(filter, pagination, {
      populate: {
        path: 'managerId',
        select: 'firstName lastName employeeCode email designation',
      },
    });
  }

  async findByIdWithManager(id: string) {
    return this.findById(id, {
      populate: {
        path: 'managerId',
        select: 'firstName lastName employeeCode email designation',
      },
    });
  }
}

export const departmentRepository = new DepartmentRepository();
