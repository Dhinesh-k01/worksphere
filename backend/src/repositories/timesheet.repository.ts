import { ITimesheet, Timesheet } from '../models/Timesheet.model.js';
import { BaseRepository } from './base.repository.js';

export class TimesheetRepository extends BaseRepository<ITimesheet> {
  constructor() {
    super(Timesheet);
  }
}

export const timesheetRepository = new TimesheetRepository();
