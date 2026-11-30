import bcrypt from 'bcryptjs';
import { ClientSession, Types } from 'mongoose';
import { env } from '../config/env.js';
import { Employee, Role, User } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { identityService } from './identity.service.js';

const BCRYPT_ROUNDS = 12;

export interface ProvisionResult {
  userId: string;
  /** true when a new login was created with the default password. */
  created: boolean;
  /** true when an existing self-registered account was linked instead. */
  linked: boolean;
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
    await User.create(
      [
        {
          _id: userId,
          email,
          passwordHash: passwordHash ?? (await this.hashDefaultPassword()),
          firstName: employee.firstName,
          lastName: employee.lastName,
          roles: [role._id],
          employeeId,
          isActive: true,
          mustChangePassword: true,
        },
      ],
      { session }
    );
    await Employee.updateOne({ _id: employeeId }, { $set: { userId } }, { session });
    return { userId: String(userId), created: true, linked: false };
  }
}

export const accountService = new AccountService();
