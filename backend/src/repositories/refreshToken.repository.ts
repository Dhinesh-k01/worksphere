import { IRefreshToken, RefreshToken } from '../models/index.js';
import { BaseRepository } from './base.repository.js';

export class RefreshTokenRepository extends BaseRepository<IRefreshToken> {
  constructor() {
    super(RefreshToken);
  }

  async findByTokenHash(tokenHash: string) {
    return this.model.findOne({ tokenHash }).exec();
  }

  async revokeFamily(familyId: string) {
    return this.model
      .updateMany(
        { familyId, isRevoked: false },
        { $set: { isRevoked: true, revokedAt: new Date() } }
      )
      .exec();
  }

  async revokeAllForUser(userId: string) {
    return this.model
      .updateMany(
        { userId, isRevoked: false },
        { $set: { isRevoked: true, revokedAt: new Date() } }
      )
      .exec();
  }
}

export const refreshTokenRepository = new RefreshTokenRepository();
