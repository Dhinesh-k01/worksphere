import { ITicket, Ticket } from '../models/Ticket.model.js';
import { BaseRepository } from './base.repository.js';

export class TicketRepository extends BaseRepository<ITicket> {
  constructor() {
    super(Ticket);
  }

  async findLatestTicketId(): Promise<string | null> {
    const doc = await this.model
      .findOne({ ticketId: /^TKT-\d+$/ })
      .sort({ ticketId: -1 })
      .select('ticketId')
      .lean()
      .exec();
    return doc?.ticketId ?? null;
  }
}

export const ticketRepository = new TicketRepository();
