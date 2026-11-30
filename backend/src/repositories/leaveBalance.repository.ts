import {
  EmployeeLeaveBalance,
  IEmployeeLeaveBalance,
} from '../models/index.js';
import { BaseRepository } from './base.repository.js';

export class LeaveBalanceRepository extends BaseRepository<IEmployeeLeaveBalance> {
  constructor() {
    super(EmployeeLeaveBalance);
  }

  async findByEmployeeAndYear(employeeId: string, year: number) {
    return this.findMany(
      { employeeId: employeeId as unknown as never, year },
      { populate: { path: 'leaveTypeId', select: 'name code isPaid defaultDaysPerYear' } }
    );
  }
}

export const leaveBalanceRepository = new LeaveBalanceRepository();
