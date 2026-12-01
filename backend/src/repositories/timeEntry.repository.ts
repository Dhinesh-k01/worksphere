import { ITimeEntry, TimeEntry } from '../models/TimeEntry.model.js';
import { BaseRepository } from './base.repository.js';

export class TimeEntryRepository extends BaseRepository<ITimeEntry> {
  constructor() {
    super(TimeEntry);
  }
}

export const timeEntryRepository = new TimeEntryRepository();
