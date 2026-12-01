import { Client, IClient } from '../models/Client.model.js';
import { BaseRepository } from './base.repository.js';

export class ClientRepository extends BaseRepository<IClient> {
  constructor() {
    super(Client);
  }

  async findByClientId(clientId: string) {
    return this.model.findOne({ clientId: clientId.trim().toUpperCase() }).lean().exec();
  }

  async findByNormalizedCompanyName(companyName: string) {
    return this.model
      .findOne({ companyNameNormalized: companyName.trim().toLowerCase() })
      .lean()
      .exec();
  }

  async findLatestClientCode(): Promise<string | null> {
    const doc = await this.model
      .findOne({ clientId: /^CLT-\d+$/ })
      .sort({ clientId: -1 })
      .select('clientId')
      .lean()
      .exec();
    return doc?.clientId ?? null;
  }
}

export const clientRepository = new ClientRepository();
