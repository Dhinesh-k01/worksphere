import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { ClientSession, Types } from 'mongoose';
import { env } from '../config/env.js';
import { Employee, Role, User } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { generateOpaqueToken, hashToken } from '../utils/jwt.js';
import { identityService } from './identity.service.js';

const BCRYPT_ROUNDS = 12;

export interface ProvisionResult {
  userId: string;
  /** true when a new invited login was created. */
  created: boolean;
  /** true when an existing account was linked instead. */
  linked: boolean;
  /** Present only transiently in-memory so the caller can dispatch the invite email after commit. */
  rawInviteToken?: string;
  inviteExpiresAt?: Date;
}

/**
 * Login accounts for admin-created employees.
 * New accounts get the configured default password (DEFAULT_USER_PASSWORD,
 * "Test@123" by default) and mustChangePassword=true, so the employee is asked
 * to choose their own password at first login.
 */
export class AccountService {
  hashDefaultPassword() {
    return bcrypt.hash(env.defaultUserPassword, BCRYPT_ROUNDS);
  }

  async provisionForEmployee(
    employee: { _id: unknown; email: string; firstName: string; lastName: string; userId?: unknown },
    session?: ClientSession,
    passwordHash?: string
  ): Promise<ProvisionResult> {
    const employeeId = String(employee._id);
    const email = employee.email.trim().toLowerCase();

    if (employee.userId) {
      return { userId: String(employee.userId), created: false, linked: false };
    }

    // A self-registered account with the same email: link it, keep its password.
    const existing = await User.findOne({ email }).session(session ?? null);
    if (existing) {
      if (existing.employeeId && String(existing.employeeId) !== employeeId) {
        throw new ApiError(409, 'This email already belongs to a login linked to another employee.');
      }
      existing.employeeId = employeeId as unknown as Types.ObjectId;
      await existing.save({ session });
      await Employee.updateOne({ _id: employeeId }, { $set: { userId: existing._id } }, { session });
      await identityService.ensureAvailableAndClaim({
        type: 'email',
        value: email,
        ownerType: 'User',
        ownerId: String(existing._id),
        linkedOtherId: employeeId,
        session,
      });
      return { userId: String(existing._id), created: false, linked: true };
    }

    const role = await Role.findOne({ slug: 'employee', isActive: true }).session(session ?? null);
    if (!role) {
      throw new ApiError(500, 'Default employee role is not configured. Run db:seed first.');
    }

    const userId = new Types.ObjectId();
    // Claim before insert so a clash fails cleanly inside the transaction.
    await identityService.ensureAvailableAndClaim({
      type: 'email',
      value: email,
      ownerType: 'User',
      ownerId: String(userId),
      linkedOtherId: employeeId,
      session,
    });
    const rawInviteToken = generateOpaqueToken(32);
    const inviteTokenHash = hashToken(rawInviteToken);
    const inviteExpiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000);
    const randomHash =
      passwordHash ?? (await bcrypt.hash(crypto.randomBytes(24).toString('hex'), BCRYPT_ROUNDS));

    await User.create(
      [
        {
          _id: userId,
          email,
          passwordHash: randomHash,
          firstName: employee.firstName,
          lastName: employee.lastName,
          roles: [role._id],
          employeeId,
          status: 'invited',
          isActive: false,
          mustChangePassword: false,
          inviteTokenHash,
          inviteExpiresAt,
        },
      ],
      { session }
    );
    await Employee.updateOne({ _id: employeeId }, { $set: { userId } }, { session });
    return {
      userId: String(userId),
      created: true,
      linked: false,
      rawInviteToken,
      inviteExpiresAt,
    };
  }
}

export const accountService = new AccountService();
