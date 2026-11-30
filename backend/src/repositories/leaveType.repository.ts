import { ILeaveType, LeaveType } from '../models/index.js';
import { BaseRepository } from './base.repository.js';

export class LeaveTypeRepository extends BaseRepository<ILeaveType> {
  constructor() {
    super(LeaveType);
  }
}

export const leaveTypeRepository = new LeaveTypeRepository();
