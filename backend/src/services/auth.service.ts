import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';
import { extractUserContext } from '../middlewares/auth.middleware.js';
import { auditLogRepository } from '../repositories/auditLog.repository.js';
import { refreshTokenRepository } from '../repositories/refreshToken.repository.js';
import { roleRepository } from '../repositories/role.repository.js';
import { userRepository } from '../repositories/user.repository.js';
import { AuthenticatedUser } from '../types/auth.types.js';
import { ApiError } from '../utils/ApiError.js';
import { generateOpaqueToken, hashToken, signAccessToken } from '../utils/jwt.js';
import { withTransaction } from '../utils/transaction.js';
import { identityService } from './identity.service.js';

const BCRYPT_ROUNDS = 12;
const REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const RESET_TTL_MS = 30 * 60 * 1000;

export interface RequestMeta {
  ipAddress?: string;
  userAgent?: string;
}

export interface AuthSessionResult {
  accessToken: string;
  refreshToken: string;
  csrfToken: string;
  user: AuthenticatedUser;
}

export class AuthService {
  private async issueSession(
    user: AuthenticatedUser,
    familyId: string,
    meta: RequestMeta
  ): Promise<AuthSessionResult> {
    const accessToken = signAccessToken({
      sub: user.userId,
      email: user.email,
      roles: user.roles,
    });

    const refreshToken = generateOpaqueToken(48);
    const tokenHash = hashToken(refreshToken);
    const csrfToken = generateOpaqueToken(24);

    await refreshTokenRepository.create({
      userId: user.userId as unknown as never,
      tokenHash,
      familyId,
      isRevoked: false,
      expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return { accessToken, refreshToken, csrfToken, user };
  }

  async register(
    input: { firstName: string; lastName?: string; email: string; password: string },
    meta: RequestMeta
  ): Promise<AuthSessionResult> {
    const normalizedEmail = input.email.trim().toLowerCase();

    const defaultRole = await roleRepository.findOne({ slug: 'employee', isActive: true });
    if (!defaultRole) {
      throw new ApiError(500, 'Default employee role is not configured. Run db:seed first.');
    }

    const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
    const createdUserId = await withTransaction(async (session) => {
      const createdUser = await userRepository.create(
        {
          firstName: input.firstName.trim(),
          lastName: (input.lastName ?? '').trim(),
          email: normalizedEmail,
          passwordHash,
          roles: [defaultRole._id as never],
          isActive: true,
        },
        session
      );

      await identityService.ensureAvailableAndClaim({
        type: 'email',
        value: normalizedEmail,
        ownerType: 'User',
        ownerId: String(createdUser._id),
        session,
      });

      return String(createdUser._id);
    });

    const userWithRoles = await userRepository.findByIdWithRoles(createdUserId);
    if (!userWithRoles) {
      throw new ApiError(500, 'Failed to load newly registered user');
    }

    const userContext = extractUserContext(userWithRoles);
    const session = await this.issueSession(userContext, crypto.randomUUID(), meta);

    await auditLogRepository.create({
      actorUserId: createdUserId as unknown as never,
      action: 'auth.register',
      entityType: 'User',
      entityId: createdUserId as unknown as never,
      metadata: { email: normalizedEmail },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return session;
  }

  async login(
    input: { email: string; password: string },
    meta: RequestMeta
  ): Promise<AuthSessionResult> {
    const userDoc = await userRepository.findByEmailWithPassword(input.email);
    if (!userDoc) {
      throw new ApiError(401, 'Invalid email or password');
    }

    if (!userDoc.isActive) {
      throw new ApiError(403, 'Account is deactivated. Contact your administrator.');
    }

    const isPasswordValid = await bcrypt.compare(input.password, userDoc.passwordHash);
    if (!isPasswordValid) {
      throw new ApiError(401, 'Invalid email or password');
    }

    userDoc.lastLoginAt = new Date();
    await userDoc.save();

    const userContext = extractUserContext(userDoc);
    const session = await this.issueSession(userContext, crypto.randomUUID(), meta);

    await auditLogRepository.create({
      actorUserId: userDoc._id as never,
      action: 'auth.login',
      entityType: 'User',
      entityId: userDoc._id as never,
      metadata: { email: userDoc.email },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return session;
  }

  async refresh(
    rawRefreshToken: string | undefined,
    meta: RequestMeta
  ): Promise<AuthSessionResult> {
    if (!rawRefreshToken) {
      throw new ApiError(401, 'Refresh token missing');
    }

    const tokenHash = hashToken(rawRefreshToken);
    const tokenDoc = await refreshTokenRepository.findByTokenHash(tokenHash);

    if (!tokenDoc) {
      throw new ApiError(401, 'Invalid refresh token');
    }

    // Reuse detection: if a revoked token is presented, revoke the entire token family
    if (tokenDoc.isRevoked) {
      await refreshTokenRepository.revokeFamily(tokenDoc.familyId);
      throw new ApiError(401, 'Refresh token reuse detected. Please log in again.');
    }

    if (tokenDoc.expiresAt.getTime() <= Date.now()) {
      tokenDoc.isRevoked = true;
      tokenDoc.revokedAt = new Date();
      await tokenDoc.save();
      throw new ApiError(401, 'Refresh token expired. Please log in again.');
    }

    const userDoc = await userRepository.findByIdWithRoles(String(tokenDoc.userId));
    if (!userDoc || !userDoc.isActive) {
      await refreshTokenRepository.revokeFamily(tokenDoc.familyId);
      throw new ApiError(401, 'User account is inactive or not found');
    }

    const userContext = extractUserContext(userDoc);
    const nextSession = await this.issueSession(userContext, tokenDoc.familyId, meta);

    tokenDoc.isRevoked = true;
    tokenDoc.revokedAt = new Date();
    tokenDoc.replacedByTokenHash = hashToken(nextSession.refreshToken);
    await tokenDoc.save();

    return nextSession;
  }

  async logout(rawRefreshToken: string | undefined, userId?: string, meta?: RequestMeta) {
    let actorId = userId;
    if (rawRefreshToken) {
      const tokenHash = hashToken(rawRefreshToken);
      const tokenDoc = await refreshTokenRepository.findByTokenHash(tokenHash);
      if (tokenDoc && !tokenDoc.isRevoked) {
        tokenDoc.isRevoked = true;
        tokenDoc.revokedAt = new Date();
        await tokenDoc.save();
        if (!actorId) actorId = String(tokenDoc.userId);
      }
    }

    if (actorId) {
      await auditLogRepository.create({
        actorUserId: actorId as unknown as never,
        action: 'auth.logout',
        entityType: 'User',
        entityId: actorId as unknown as never,
        ipAddress: meta?.ipAddress,
        userAgent: meta?.userAgent,
      });
    }
  }

  async forgotPassword(email: string, meta: RequestMeta) {
    const userDoc = await userRepository.findByEmailWithPassword(email);
    if (!userDoc || !userDoc.isActive) {
      // Do not reveal whether the email exists
      return { message: 'If an account exists, a password reset link has been issued.' };
    }

    const rawToken = generateOpaqueToken(32);
    userDoc.passwordResetTokenHash = hashToken(rawToken);
    userDoc.passwordResetExpiresAt = new Date(Date.now() + RESET_TTL_MS);
    await userDoc.save();

    await auditLogRepository.create({
      actorUserId: userDoc._id as never,
      action: 'auth.forgot_password',
      entityType: 'User',
      entityId: userDoc._id as never,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return {
      message: 'If an account exists, a password reset link has been issued.',
      ...(env.nodeEnv === 'development' ? { resetToken: rawToken } : {}),
    };
  }

  async resetPassword(token: string, newPassword: string, meta: RequestMeta) {
    const tokenHash = hashToken(token);
    const userDoc = await userRepository.findByResetTokenHash(tokenHash);

    if (!userDoc) {
      throw new ApiError(400, 'Invalid or expired password reset token');
    }

    if (newPassword === env.defaultUserPassword) {
      throw new ApiError(400, 'Choose a password other than the default password');
    }
    userDoc.passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
    userDoc.mustChangePassword = false;
    userDoc.passwordResetTokenHash = undefined;
    userDoc.passwordResetExpiresAt = undefined;
    await userDoc.save();

    await refreshTokenRepository.revokeAllForUser(String(userDoc._id));

    await auditLogRepository.create({
      actorUserId: userDoc._id as never,
      action: 'auth.password_reset',
      entityType: 'User',
      entityId: userDoc._id as never,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });
  }

  async getCurrentUser(userId: string): Promise<AuthenticatedUser> {
    const userDoc = await userRepository.findByIdWithRoles(userId);
    if (!userDoc || !userDoc.isActive) {
      throw new ApiError(401, 'User account not found or inactive');
    }
    return extractUserContext(userDoc);
  }

  async updateProfile(
    userId: string,
    input: { firstName: string; lastName?: string },
    meta: RequestMeta
  ): Promise<AuthenticatedUser> {
    const safeLastName = (input.lastName ?? '').trim();
    await userRepository.updateById(userId, {
      $set: { firstName: input.firstName.trim(), lastName: safeLastName },
    });

    await auditLogRepository.create({
      actorUserId: userId as unknown as never,
      action: 'auth.profile_update',
      entityType: 'User',
      entityId: userId as unknown as never,
      metadata: { firstName: input.firstName.trim(), lastName: safeLastName },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return this.getCurrentUser(userId);
  }

  async changePassword(
    userId: string,
    email: string,
    input: { currentPassword: string; newPassword: string },
    meta: RequestMeta
  ): Promise<void> {
    const userDoc = await userRepository.findByEmailWithPassword(email);
    if (!userDoc) {
      throw new ApiError(404, 'User not found');
    }

    const isMatch = await bcrypt.compare(input.currentPassword, userDoc.passwordHash);
    if (!isMatch) {
      throw new ApiError(400, 'Current password is incorrect');
    }
    if (input.newPassword === input.currentPassword) {
      throw new ApiError(400, 'New password must be different from your current password');
    }
    if (input.newPassword === env.defaultUserPassword) {
      throw new ApiError(400, 'Choose a password other than the default password');
    }

    userDoc.passwordHash = await bcrypt.hash(input.newPassword, BCRYPT_ROUNDS);
    userDoc.mustChangePassword = false;
    await userDoc.save();

    await auditLogRepository.create({
      actorUserId: userDoc._id as never,
      action: 'auth.password_change',
      entityType: 'User',
      entityId: userDoc._id as never,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });
  }
}

export const authService = new AuthService();
