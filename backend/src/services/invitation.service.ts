import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Types } from 'mongoose';
import { env } from '../config/env.js';
import { dispatchEmailJob } from '../jobs/dispatcher.js';
import { Client, Employee, Role, User } from '../models/index.js';
import { auditLogRepository } from '../repositories/auditLog.repository.js';
import { refreshTokenRepository } from '../repositories/refreshToken.repository.js';
import { userRepository } from '../repositories/user.repository.js';
import { AuthenticatedUser } from '../types/auth.types.js';
import { ApiError } from '../utils/ApiError.js';
import { generateOpaqueToken, hashToken } from '../utils/jwt.js';
import { RequestMeta } from './auth.service.js';
import { identityService } from './identity.service.js';

const BCRYPT_ROUNDS = 12;

export type InviteDisplayStatus = 'invited' | 'active' | 'expired' | 'disabled';

export const computeInviteDisplayStatus = (
  user: {
    status?: string;
    isActive?: boolean;
    inviteExpiresAt?: Date | string | null;
  } | null | undefined,
  now = new Date()
): InviteDisplayStatus => {
  if (!user) return 'disabled';
  if (user.status === 'disabled' || (!user.isActive && user.status !== 'invited')) {
    return 'disabled';
  }
  if (user.status === 'active' && user.isActive) {
    return 'active';
  }
  if (user.status === 'invited') {
    if (user.inviteExpiresAt && new Date(user.inviteExpiresAt).getTime() <= now.getTime()) {
      return 'expired';
    }
    return 'invited';
  }
  return 'disabled';
};

export const validateInviteState = (
  user: {
    status?: string;
    isActive?: boolean;
    inviteExpiresAt?: Date | string | null;
    inviteUsedAt?: Date | string | null;
  } | null,
  now = new Date()
): void => {
  if (!user) {
    throw new ApiError(400, 'Invalid invitation link. Please request a new invitation.');
  }
  if (user.status === 'disabled') {
    throw new ApiError(403, 'This invitation has been revoked or the account is disabled.');
  }
  if (user.inviteUsedAt || (user.status === 'active' && user.isActive)) {
    throw new ApiError(400, 'This invitation has already been used. Please sign in normally.');
  }
  if (!user.inviteExpiresAt || new Date(user.inviteExpiresAt).getTime() <= now.getTime()) {
    throw new ApiError(400, 'This invitation link has expired. Please ask your administrator to resend it.');
  }
};

export const generateSingleUseInvite = (expiryHours = 48) => {
  const clampedHours = Math.min(72, Math.max(24, Math.floor(expiryHours)));
  const rawToken = generateOpaqueToken(32);
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + clampedHours * 60 * 60 * 1000);
  return { rawToken, tokenHash, expiresAt };
};

export class InvitationService {
  private async resolveAssignableEmployeeRole(
    roleId: string | undefined,
    actor: AuthenticatedUser
  ) {
    const role = roleId
      ? await Role.findOne({ _id: roleId, isActive: true }).lean()
      : await Role.findOne({ slug: 'employee', isActive: true }).lean();

    if (!role) {
      throw new ApiError(400, 'Selected role does not exist or is inactive');
    }
    if (role.slug === 'client') {
      throw new ApiError(400, 'Client role cannot be assigned to an internal employee');
    }
    const canManageSuperAdmin =
      actor.roles.includes('super_admin') || actor.permissions.includes('roles.manage');
    if (role.slug === 'super_admin' && !canManageSuperAdmin) {
      throw new ApiError(403, 'Only Super Admin or Role Managers can assign the Super Admin role');
    }
    return role;
  }

  async createEmployeeInvite(
    input: { employeeId: string; roleId?: string; expiryHours?: number },
    actor: AuthenticatedUser,
    meta: RequestMeta = {}
  ) {
    const employee = await Employee.findById(input.employeeId).lean();
    if (!employee) throw new ApiError(404, 'Employee not found');
    if (employee.employmentStatus === 'inactive' || employee.employmentStatus === 'terminated') {
      throw new ApiError(400, 'Cannot invite an inactive or terminated employee');
    }

    const role = await this.resolveAssignableEmployeeRole(input.roleId, actor);
    const email = employee.email.trim().toLowerCase();
    const { rawToken, tokenHash, expiresAt } = generateSingleUseInvite(input.expiryHours);

    let user = await User.findOne({
      $or: [{ _id: employee.userId }, { email }],
    });

    if (user && user.clientId) {
      throw new ApiError(409, 'Email is already associated with a Client Portal account');
    }

    if (user) {
      if (user.status === 'active' && user.isActive) {
        throw new ApiError(409, 'Employee already has an active login account');
      }
      user.roles = [role._id as Types.ObjectId];
      user.employeeId = employee._id as Types.ObjectId;
      user.status = 'invited';
      user.isActive = false;
      user.inviteTokenHash = tokenHash;
      user.inviteExpiresAt = expiresAt;
      user.inviteUsedAt = undefined;
      user.invitedByUserId = new Types.ObjectId(actor.userId);
      await user.save();
    } else {
      const placeholderPasswordHash = await bcrypt.hash(crypto.randomBytes(24).toString('hex'), BCRYPT_ROUNDS);
      user = await User.create({
        email,
        passwordHash: placeholderPasswordHash,
        firstName: employee.firstName,
        lastName: employee.lastName,
        roles: [role._id],
        employeeId: employee._id,
        status: 'invited',
        isActive: false,
        mustChangePassword: false,
        inviteTokenHash: tokenHash,
        inviteExpiresAt: expiresAt,
        invitedByUserId: new Types.ObjectId(actor.userId),
      });
      await identityService.ensureAvailableAndClaim({
        type: 'email',
        value: email,
        ownerType: 'User',
        ownerId: String(user._id),
        linkedOtherId: String(employee._id),
      });
    }

    if (!employee.userId || String(employee.userId) !== String(user._id)) {
      await Employee.updateOne({ _id: employee._id }, { $set: { userId: user._id } });
    }

    const acceptUrl = `${env.appPublicUrl.replace(/\/$/, '')}/accept-invite?token=${rawToken}`;
    await dispatchEmailJob(
      {
        kind: 'employee_invite',
        to: email,
        subject: 'You are invited to WorkSphere',
        text: `Hello ${employee.firstName},\n\nYou have been invited to join WorkSphere. Click the link below to set your password and activate your account (valid until ${expiresAt.toUTCString()}):\n${acceptUrl}\n\nThis invitation is single-use.`,
      },
      `${String(user._id)}-${tokenHash.slice(0, 12)}`
    );

    await auditLogRepository.create({
      actorUserId: new Types.ObjectId(actor.userId),
      action: 'invitation.employee_create',
      entityType: 'User',
      entityId: user._id as Types.ObjectId,
      metadata: { employeeId: String(employee._id), roleSlug: role.slug, expiresAt },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return {
      userId: String(user._id),
      email: user.email,
      status: 'invited' as const,
      inviteExpiresAt: expiresAt,
      role: role.slug,
    };
  }

  async createClientInvite(
    input: {
      clientId: string;
      email: string;
      firstName: string;
      lastName?: string;
      expiryHours?: number;
    },
    actor: AuthenticatedUser,
    meta: RequestMeta = {}
  ) {
    const client = await Client.findById(input.clientId).select('_id companyName status').lean();
    if (!client) throw new ApiError(404, 'Client not found');

    const clientRole = await Role.findOne({ slug: 'client', isActive: true }).lean();
    if (!clientRole) throw new ApiError(500, 'Client role is not configured. Run db:seed first.');

    const email = input.email.trim().toLowerCase();
    const { rawToken, tokenHash, expiresAt } = generateSingleUseInvite(input.expiryHours);

    let user = await User.findOne({ email });
    if (user) {
      if (user.employeeId) {
        throw new ApiError(409, 'Email belongs to an internal employee and cannot be invited as a client');
      }
      if (user.clientId && String(user.clientId) !== input.clientId) {
        throw new ApiError(409, 'Email belongs to a different client organization');
      }
      if (user.status === 'active' && user.isActive) {
        throw new ApiError(409, 'Client user already has an active portal account');
      }
      user.clientId = new Types.ObjectId(input.clientId);
      user.roles = [clientRole._id as Types.ObjectId];
      user.status = 'invited';
      user.isActive = false;
      user.inviteTokenHash = tokenHash;
      user.inviteExpiresAt = expiresAt;
      user.inviteUsedAt = undefined;
      user.invitedByUserId = new Types.ObjectId(actor.userId);
      await user.save();
    } else {
      const placeholderPasswordHash = await bcrypt.hash(crypto.randomBytes(24).toString('hex'), BCRYPT_ROUNDS);
      user = await User.create({
        email,
        passwordHash: placeholderPasswordHash,
        firstName: input.firstName.trim(),
        lastName: (input.lastName || '').trim(),
        roles: [clientRole._id],
        clientId: new Types.ObjectId(input.clientId),
        status: 'invited',
        isActive: false,
        mustChangePassword: false,
        inviteTokenHash: tokenHash,
        inviteExpiresAt: expiresAt,
        invitedByUserId: new Types.ObjectId(actor.userId),
      });
    }

    const acceptUrl = `${env.appPublicUrl.replace(/\/$/, '')}/accept-invite?token=${rawToken}`;
    await dispatchEmailJob(
      {
        kind: 'client_invite',
        to: email,
        subject: `WorkSphere Client Portal Invitation — ${client.companyName}`,
        text: `Hello ${input.firstName},\n\nYou have been invited to the WorkSphere Client Portal for ${client.companyName}. Set your password to activate your account (valid until ${expiresAt.toUTCString()}):\n${acceptUrl}`,
      },
      `${String(user._id)}-${tokenHash.slice(0, 12)}`
    );

    await auditLogRepository.create({
      actorUserId: new Types.ObjectId(actor.userId),
      action: 'invitation.client_create',
      entityType: 'User',
      entityId: user._id as Types.ObjectId,
      metadata: { clientId: input.clientId, email, expiresAt },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return {
      _id: user._id,
      userId: String(user._id),
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      clientId: user.clientId,
      status: 'invited' as const,
      inviteExpiresAt: expiresAt,
    };
  }

  async resendInvite(
    userId: string,
    expiryHours: number | undefined,
    actor: AuthenticatedUser,
    meta: RequestMeta = {}
  ) {
    const user = await User.findById(userId);
    if (!user) throw new ApiError(404, 'Invited user account not found');
    if (user.status === 'active' && user.isActive) {
      throw new ApiError(400, 'Account is already active');
    }

    const { rawToken, tokenHash, expiresAt } = generateSingleUseInvite(expiryHours);
    user.status = 'invited';
    user.isActive = false;
    user.inviteTokenHash = tokenHash;
    user.inviteExpiresAt = expiresAt;
    user.inviteUsedAt = undefined;
    user.invitedByUserId = new Types.ObjectId(actor.userId);
    await user.save();

    const acceptUrl = `${env.appPublicUrl.replace(/\/$/, '')}/accept-invite?token=${rawToken}`;
    await dispatchEmailJob(
      {
        kind: user.clientId ? 'client_invite' : 'employee_invite',
        to: user.email,
        subject: 'WorkSphere — New Invitation Link',
        text: `Hello ${user.firstName},\n\nA new WorkSphere invitation link has been issued (previous links are now invalid). Set your password before ${expiresAt.toUTCString()}:\n${acceptUrl}`,
      },
      `${String(user._id)}-${tokenHash.slice(0, 12)}`
    );

    await auditLogRepository.create({
      actorUserId: new Types.ObjectId(actor.userId),
      action: 'invitation.resend',
      entityType: 'User',
      entityId: user._id as Types.ObjectId,
      metadata: { email: user.email, expiresAt },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return {
      userId: String(user._id),
      email: user.email,
      status: 'invited' as const,
      inviteExpiresAt: expiresAt,
    };
  }

  async revokeInvite(
    userId: string,
    actor: AuthenticatedUser,
    reason?: string,
    meta: RequestMeta = {}
  ) {
    const user = await User.findById(userId);
    if (!user) throw new ApiError(404, 'User account not found');

    user.status = 'disabled';
    user.isActive = false;
    user.inviteTokenHash = undefined;
    user.inviteExpiresAt = undefined;
    user.disabledAt = new Date();
    user.disabledByUserId = new Types.ObjectId(actor.userId);
    user.disabledReason = reason?.trim() || 'Invitation revoked / account disabled';
    await user.save();

    await refreshTokenRepository.revokeAllForUser(String(user._id));

    await auditLogRepository.create({
      actorUserId: new Types.ObjectId(actor.userId),
      action: 'invitation.revoke',
      entityType: 'User',
      entityId: user._id as Types.ObjectId,
      metadata: { email: user.email, reason: user.disabledReason },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return {
      userId: String(user._id),
      status: 'disabled' as const,
    };
  }

  async validateInviteToken(rawToken: string) {
    const tokenHash = hashToken(rawToken);
    const user = await userRepository.findByInviteTokenHash(tokenHash);
    validateInviteState(user);

    return {
      email: user!.email,
      firstName: user!.firstName,
      lastName: user!.lastName,
      expiresAt: user!.inviteExpiresAt,
    };
  }

  async acceptInvitation(rawToken: string, password: string, meta: RequestMeta = {}) {
    const tokenHash = hashToken(rawToken);
    const user = await userRepository.findByInviteTokenHash(tokenHash);
    validateInviteState(user);

    user!.passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    user!.status = 'active';
    user!.isActive = true;
    user!.mustChangePassword = false;
    user!.inviteUsedAt = new Date();
    user!.inviteTokenHash = undefined;
    user!.inviteExpiresAt = undefined;
    await user!.save();

    await auditLogRepository.create({
      actorUserId: user!._id as Types.ObjectId,
      action: 'invitation.accept',
      entityType: 'User',
      entityId: user!._id as Types.ObjectId,
      metadata: { email: user!.email },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return {
      email: user!.email,
      status: 'active' as const,
    };
  }
}

export const invitationService = new InvitationService();
