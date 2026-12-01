import { IReimbursement, Reimbursement } from '../models/Reimbursement.model.js';
import { BaseRepository } from './base.repository.js';

export class ReimbursementRepository extends BaseRepository<IReimbursement> {
  constructor() {
    super(Reimbursement);
  }

  async findLatestId(): Promise<string | null> {
    const doc = await this.model
      .findOne({ reimbursementId: /^RMB-\d+$/ })
      .sort({ reimbursementId: -1 })
      .select('reimbursementId')
      .lean()
      .exec();
    return doc?.reimbursementId ?? null;
  }
}

export const reimbursementRepository = new ReimbursementRepository();
