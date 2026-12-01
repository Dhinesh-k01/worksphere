import { IUser, User } from '../models/index.js';
import { PaginatedResult, PaginationOptions } from '../types/pagination.types.js';
import { BaseRepository } from './base.repository.js';

export class UserRepository extends BaseRepository<IUser> {
  constructor() {
    super(User);
  }

  async findPaginatedWithRoles(
    filter: Record<string, unknown>,
    pagination: PaginationOptions
  ): Promise<PaginatedResult<Record<string, unknown>>> {
    return this.findPaginated(filter, pagination, {
      projection: {
        passwordHash: 0,
        passwordResetTokenHash: 0,
        passwordResetExpiresAt: 0,
        inviteTokenHash: 0,
        inviteExpiresAt: 0,
      },
      populate: { path: 'roles', select: 'name slug' },
    });
  }

  async findByEmailWithPassword(email: string) {
    return this.model
      .findOne({ email: email.toLowerCase() })
      .select('+passwordHash')
      .populate({
        path: 'roles',
        populate: { path: 'permissions', select: 'key' },
      })
      .exec();
  }

  async findByIdWithRoles(id: string) {
    return this.model
      .findById(id)
      .populate({
        path: 'roles',
        populate: { path: 'permissions', select: 'key' },
      })
      .lean()
      .exec();
  }

  async findByResetTokenHash(tokenHash: string) {
    return this.model
      .findOne({
        passwordResetTokenHash: tokenHash,
        passwordResetExpiresAt: { $gt: new Date() },
      })
      .select('+passwordResetTokenHash +passwordResetExpiresAt')
      .exec();
  }

  async findByInviteTokenHash(tokenHash: string) {
    return this.model
      .findOne({ inviteTokenHash: tokenHash })
      .select('+inviteTokenHash +inviteExpiresAt')
      .populate('roles', 'name slug')
      .exec();
  }
}

export const userRepository = new UserRepository();
