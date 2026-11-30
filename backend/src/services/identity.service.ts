import { ClientSession } from 'mongoose';
import { Employee, IdentityRegistry, User } from '../models/index.js';
import { IdentityType } from '../models/IdentityRegistry.model.js';
import { ApiError } from '../utils/ApiError.js';

interface ClaimIdentityParams {
  type: IdentityType;
  value: string;
  ownerType: 'User' | 'Employee';
  ownerId: string;
  linkedOtherId?: string;
  session?: ClientSession;
}

const DUPLICATE_MESSAGE: Record<IdentityType, string> = {
  email: 'This email address is already registered with another employee or user.',
  phone: 'This mobile number is already registered with another employee or user.',
};

export class IdentityService {
  private async checkLegacyCollections(
    type: IdentityType,
    value: string,
    ownerType: 'User' | 'Employee',
    ownerId: string,
    linkedOtherId?: string
  ): Promise<void> {
    if (type === 'email') {
      const existingUser = await User.findOne({ email: value }).select('_id employeeId').lean();
      if (existingUser) {
        const isSelf = ownerType === 'User' && String(existingUser._id) === ownerId;
        const isLinked =
          ownerType === 'Employee' &&
          (String(existingUser._id) === linkedOtherId ||
            String(existingUser.employeeId) === ownerId);
        if (!isSelf && !isLinked) {
          throw new ApiError(409, DUPLICATE_MESSAGE.email);
        }
      }

      const existingEmp = await Employee.findOne({ email: value }).select('_id userId').lean();
      if (existingEmp) {
        const isSelf = ownerType === 'Employee' && String(existingEmp._id) === ownerId;
        const isLinked =
          ownerType === 'User' &&
          (String(existingEmp._id) === linkedOtherId ||
            String(existingEmp.userId) === ownerId);
        if (!isSelf && !isLinked) {
          throw new ApiError(409, DUPLICATE_MESSAGE.email);
        }
      }
      return;
    }

    // Phone check across both collections (handling legacy `phone` or `phoneE164`)
    const bareDigits = value.replace(/^\+\d{1,3}/, '');
    const phoneQuery = { $or: [{ phoneE164: value }, { phone: value }, { phone: bareDigits }] };

    const existingUser = await User.findOne(phoneQuery).select('_id employeeId').lean();
    if (existingUser) {
      const isSelf = ownerType === 'User' && String(existingUser._id) === ownerId;
      const isLinked =
        ownerType === 'Employee' &&
        (String(existingUser._id) === linkedOtherId ||
          String(existingUser.employeeId) === ownerId);
      if (!isSelf && !isLinked) {
        throw new ApiError(409, DUPLICATE_MESSAGE.phone);
      }
    }

    const existingEmp = await Employee.findOne(phoneQuery).select('_id userId').lean();
    if (existingEmp) {
      const isSelf = ownerType === 'Employee' && String(existingEmp._id) === ownerId;
      const isLinked =
        ownerType === 'User' &&
        (String(existingEmp._id) === linkedOtherId ||
          String(existingEmp.userId) === ownerId);
      if (!isSelf && !isLinked) {
        throw new ApiError(409, DUPLICATE_MESSAGE.phone);
      }
    }
  }

  async ensureAvailableAndClaim(params: ClaimIdentityParams): Promise<void> {
    const { type, value, ownerType, ownerId, linkedOtherId, session } = params;

    await this.checkLegacyCollections(type, value, ownerType, ownerId, linkedOtherId);

    const existing = await IdentityRegistry.findOne({ type, value })
      .session(session ?? null)
      .exec();

    if (existing) {
      const sameUser =
        ownerType === 'User'
          ? String(existing.userId) === ownerId
          : Boolean(linkedOtherId && String(existing.userId) === linkedOtherId);
      const sameEmp =
        ownerType === 'Employee'
          ? String(existing.employeeId) === ownerId
          : Boolean(linkedOtherId && String(existing.employeeId) === linkedOtherId);

      const belongsToOtherUser =
        existing.userId &&
        !(ownerType === 'User' ? String(existing.userId) === ownerId : sameUser);
      const belongsToOtherEmp =
        existing.employeeId &&
        !(ownerType === 'Employee' ? String(existing.employeeId) === ownerId : sameEmp);

      if (belongsToOtherUser || belongsToOtherEmp) {
        throw new ApiError(409, DUPLICATE_MESSAGE[type]);
      }

      if (ownerType === 'User') existing.userId = ownerId as unknown as never;
      if (ownerType === 'Employee') existing.employeeId = ownerId as unknown as never;
      await existing.save({ session });
      return;
    }

    try {
      await IdentityRegistry.create(
        [
          {
            type,
            value,
            userId:
              ownerType === 'User'
                ? ownerId
                : linkedOtherId || undefined,
            employeeId:
              ownerType === 'Employee'
                ? ownerId
                : linkedOtherId || undefined,
          },
        ],
        { session }
      );
    } catch (err: unknown) {
      if ((err as { code?: number }).code === 11000) {
        throw new ApiError(409, DUPLICATE_MESSAGE[type]);
      }
      throw err;
    }
  }

  async releaseIdentity(params: {
    type: IdentityType;
    value?: string;
    ownerType: 'User' | 'Employee';
    ownerId: string;
    session?: ClientSession;
  }): Promise<void> {
    if (!params.value) return;
    const entry = await IdentityRegistry.findOne({
      type: params.type,
      value: params.value,
    })
      .session(params.session ?? null)
      .exec();
    if (!entry) return;

    if (params.ownerType === 'User' && String(entry.userId) === params.ownerId) {
      entry.userId = undefined;
    }
    if (
      params.ownerType === 'Employee' &&
      String(entry.employeeId) === params.ownerId
    ) {
      entry.employeeId = undefined;
    }

    if (!entry.userId && !entry.employeeId) {
      await entry.deleteOne({ session: params.session });
    } else {
      await entry.save({ session: params.session });
    }
  }
}

export const identityService = new IdentityService();
