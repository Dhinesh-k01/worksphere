import { Attendance, IAttendance } from '../models/index.js';
import { PaginatedResult, PaginationOptions } from '../types/pagination.types.js';
import { BaseRepository } from './base.repository.js';

export class AttendanceRepository extends BaseRepository<IAttendance> {
  constructor() {
    super(Attendance);
  }

  async findByEmployeeAndDate(employeeId: string, dateKey: string) {
    return this.model.findOne({ employeeId, dateKey }).exec();
  }

  async findPaginatedWithEmployee(
    filter: Record<string, unknown>,
    pagination: PaginationOptions
  ): Promise<PaginatedResult<Record<string, unknown>>> {
    return this.findPaginated(filter, pagination, {
      populate: {
        path: 'employeeId',
        select: 'firstName lastName employeeCode designation',
      },
    });
  }
}

export const attendanceRepository = new AttendanceRepository();
