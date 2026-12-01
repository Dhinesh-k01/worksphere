import { Types } from 'mongoose';
import { env } from '../config/env.js';
import { dispatchEmailJob } from '../jobs/dispatcher.js';
import { Employee, User } from '../models/index.js';
import { auditLogRepository } from '../repositories/auditLog.repository.js';
import { departmentRepository } from '../repositories/department.repository.js';
import { employeeRepository } from '../repositories/employee.repository.js';
import { refreshTokenRepository } from '../repositories/refreshToken.repository.js';
import { PaginationOptions } from '../types/pagination.types.js';
import { ApiError } from '../utils/ApiError.js';
import { normalizeAndValidatePhone } from '../utils/phone.js';
import { withTransaction } from '../utils/transaction.js';
import { RequestMeta } from './auth.service.js';
import { cacheService } from './cache.service.js';
import { identityService } from './identity.service.js';
import { accountService, ProvisionResult } from './account.service.js';

export class EmployeeService {
  private async validateReferences(
    departmentId?: string,
    reportingManagerId?: string | null,
    selfId?: string
  ) {
    if (departmentId) {
      const dept = await departmentRepository.findById(departmentId);
      if (!dept || !dept.isActive) {
        throw new ApiError(400, 'Referenced department does not exist or is inactive');
      }
    }

    if (reportingManagerId) {
      if (selfId && reportingManagerId === selfId) {
        throw new ApiError(400, 'An employee cannot report to themselves');
      }
      const manager = await employeeRepository.findById(reportingManagerId);
      if (!manager) {
        throw new ApiError(400, 'Referenced reporting manager does not exist');
      }
    }
  }

  async listEmployees(
    pagination: PaginationOptions,
    filters: {
      departmentId?: string;
      designation?: string;
      employmentStatus?: string;
      reportingManagerId?: string;
      joiningDateFrom?: string;
      joiningDateTo?: string;
    }
  ) {
    const query: Record<string, unknown> = {};
    if (filters.departmentId) query.departmentId = filters.departmentId;
    if (filters.employmentStatus) query.employmentStatus = filters.employmentStatus;
    if (filters.reportingManagerId) query.reportingManagerId = filters.reportingManagerId;
    if (filters.designation) {
      query.designation = { $regex: filters.designation, $options: 'i' };
    }
    if (filters.joiningDateFrom || filters.joiningDateTo) {
      const dateRange: Record<string, Date> = {};
      if (filters.joiningDateFrom) dateRange.$gte = new Date(filters.joiningDateFrom);
      if (filters.joiningDateTo) {
        const end = new Date(filters.joiningDateTo);
        end.setUTCHours(23, 59, 59, 999);
        dateRange.$lte = end;
      }
      query.joiningDate = dateRange;
    }
    if (pagination.search) {
      const escaped = pagination.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      query.$or = [
        { firstName: { $regex: escaped, $options: 'i' } },
        { lastName: { $regex: escaped, $options: 'i' } },
        { email: { $regex: escaped, $options: 'i' } },
        { employeeCode: { $regex: escaped, $options: 'i' } },
        { designation: { $regex: escaped, $options: 'i' } },
        { mobileNumber: { $regex: escaped, $options: 'i' } },
        { phoneE164: { $regex: escaped, $options: 'i' } },
        { phone: { $regex: escaped, $options: 'i' } },
      ];
    }
    return employeeRepository.findPaginatedWithRelations(query, pagination);
  }

  async getEmployeeById(id: string) {
    const emp = await employeeRepository.findByIdWithRelations(id);
    if (!emp) {
      throw new ApiError(404, 'Employee not found');
    }
    return emp;
  }

  async createEmployee(
    input: {
      employeeCode: string;
      firstName: string;
      lastName?: string;
      email: string;
      countryCode?: string;
      mobileNumber?: string;
      phone?: string;
      departmentId: string;
      designation: string;
      joiningDate: Date;
      employmentStatus?: 'active' | 'inactive' | 'on_leave' | 'terminated';
      reportingManagerId?: string | null;
      profilePhotoUrl?: string;
      address?: Record<string, string | undefined>;
    },
    actorUserId: string,
    meta: RequestMeta
  ) {
    const normalizedEmail = input.email.trim().toLowerCase();
    const rawMobile = input.mobileNumber ?? input.phone ?? '';
    const normPhone = normalizeAndValidatePhone(input.countryCode, rawMobile);

    const duplicateCode = await employeeRepository.exists({
      employeeCode: input.employeeCode,
    });
    if (duplicateCode) {
      throw new ApiError(409, `Employee ID "${input.employeeCode}" already exists`);
    }

    await this.validateReferences(input.departmentId, input.reportingManagerId);

    let account: ProvisionResult | undefined;
    const createdId = await withTransaction(async (session) => {
      const created = await employeeRepository.create(
        {
          employeeCode: input.employeeCode,
          firstName: input.firstName.trim(),
          lastName: (input.lastName ?? '').trim(),
          email: normalizedEmail,
          phone: normPhone.mobileNumber,
          countryCode: normPhone.countryCode,
          mobileNumber: normPhone.mobileNumber,
          phoneE164: normPhone.phoneE164,
          departmentId: input.departmentId as unknown as never,
          designation: input.designation.trim(),
          joiningDate: input.joiningDate,
          employmentStatus: input.employmentStatus ?? 'active',
          reportingManagerId: input.reportingManagerId
            ? (input.reportingManagerId as unknown as never)
            : undefined,
          profilePhotoUrl: input.profilePhotoUrl || undefined,
          address: input.address,
        },
        session
      );

      const empId = String(created._id);
      await identityService.ensureAvailableAndClaim({
        type: 'email',
        value: normalizedEmail,
        ownerType: 'Employee',
        ownerId: empId,
        session,
      });
      await identityService.ensureAvailableAndClaim({
        type: 'phone',
        value: normPhone.phoneE164,
        ownerType: 'Employee',
        ownerId: empId,
        session,
      });

      // Every admin-created employee gets a login (default password, must change on first login).
      account = await accountService.provisionForEmployee(
        {
          _id: empId,
          email: normalizedEmail,
          firstName: input.firstName.trim(),
          lastName: (input.lastName ?? '').trim(),
        },
        session
      );

      return empId;
    });

    if (account?.created && account.rawInviteToken && account.inviteExpiresAt) {
      const acceptUrl = `${env.appPublicUrl.replace(/\/$/, '')}/accept-invite?token=${account.rawInviteToken}`;
      await dispatchEmailJob(
        {
          kind: 'employee_invite',
          to: normalizedEmail,
          subject: 'You are invited to WorkSphere',
          text: `Hello ${input.firstName.trim()},\n\nYou have been invited to join WorkSphere. Click the link below to set your password and activate your account (valid until ${account.inviteExpiresAt.toUTCString()}):\n${acceptUrl}`,
        },
        `${account.userId}-initial`
      );
    }

    await auditLogRepository.create({
      actorUserId: actorUserId as unknown as never,
      action: 'employee.create',
      entityType: 'Employee',
      entityId: createdId as unknown as never,
      metadata: {
        employeeCode: input.employeeCode,
        email: normalizedEmail,
        phoneE164: normPhone.phoneE164,
        loginAccount: account ? { userId: account.userId, created: account.created, linked: account.linked } : undefined,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    await cacheService.invalidatePattern('ws:dashboard:*');
    const employee = await employeeRepository.findByIdWithRelations(createdId);
    // The password itself is never returned; the admin knows the configured default.
    return {
      ...employee,
      loginAccount: {
        created: Boolean(account?.created),
        linkedExisting: Boolean(account?.linked),
        mustChangePassword: Boolean(account?.created),
      },
    };
  }

  async updateEmployee(
    id: string,
    input: Record<string, unknown>,
    actorUserId: string,
    meta: RequestMeta
  ) {
    const existing = await employeeRepository.findById(id);
    if (!existing) {
      throw new ApiError(404, 'Employee not found');
    }

    await this.validateReferences(
      input.departmentId as string | undefined,
      input.reportingManagerId as string | null | undefined,
      id
    );

    const updatePayload: Record<string, unknown> = { ...input };
    if (input.reportingManagerId === null || input.reportingManagerId === '') {
      updatePayload.reportingManagerId = null;
    }
    if (input.profilePhotoUrl === '') {
      updatePayload.profilePhotoUrl = null;
    }

    const nextEmail =
      typeof input.email === 'string'
        ? input.email.trim().toLowerCase()
        : undefined;
    if (nextEmail) {
      updatePayload.email = nextEmail;
    }

    let nextPhoneE164: string | undefined;
    if (input.mobileNumber !== undefined || input.phone !== undefined) {
      const rawMobile = String(input.mobileNumber ?? input.phone ?? '');
      const cc = String(
        input.countryCode ?? (existing.countryCode as string | undefined) ?? '+91'
      );
      const normPhone = normalizeAndValidatePhone(cc, rawMobile);
      updatePayload.countryCode = normPhone.countryCode;
      updatePayload.mobileNumber = normPhone.mobileNumber;
      updatePayload.phoneE164 = normPhone.phoneE164;
      updatePayload.phone = normPhone.mobileNumber;
      nextPhoneE164 = normPhone.phoneE164;
    }

    const linkedUserId = existing.userId ? String(existing.userId) : undefined;

    await withTransaction(async (session) => {
      if (nextEmail && nextEmail !== existing.email) {
        await identityService.ensureAvailableAndClaim({
          type: 'email',
          value: nextEmail,
          ownerType: 'Employee',
          ownerId: id,
          linkedOtherId: linkedUserId,
          session,
        });
        await identityService.releaseIdentity({
          type: 'email',
          value: String(existing.email),
          ownerType: 'Employee',
          ownerId: id,
          session,
        });
      }

      if (nextPhoneE164 && nextPhoneE164 !== existing.phoneE164) {
        await identityService.ensureAvailableAndClaim({
          type: 'phone',
          value: nextPhoneE164,
          ownerType: 'Employee',
          ownerId: id,
          linkedOtherId: linkedUserId,
          session,
        });
        if (existing.phoneE164) {
          await identityService.releaseIdentity({
            type: 'phone',
            value: String(existing.phoneE164),
            ownerType: 'Employee',
            ownerId: id,
            session,
          });
        }
      }

      await employeeRepository.updateById(id, { $set: updatePayload }, session);
    });

    await auditLogRepository.create({
      actorUserId: actorUserId as unknown as never,
      action: 'employee.update',
      entityType: 'Employee',
      entityId: id as unknown as never,
      metadata: updatePayload,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    await cacheService.invalidatePattern('ws:dashboard:*');
    return employeeRepository.findByIdWithRelations(id);
  }

  async deactivateEmployee(
    id: string,
    actorUserId: string,
    meta: RequestMeta,
    reason?: string
  ) {
    const existing = await employeeRepository.findById(id);
    if (!existing) {
      throw new ApiError(404, 'Employee not found');
    }

    await employeeRepository.updateById(id, {
      $set: { employmentStatus: 'inactive' },
    });

    if (existing.userId) {
      await User.updateOne(
        { _id: existing.userId },
        {
          $set: {
            status: 'disabled',
            isActive: false,
            inviteTokenHash: null,
            inviteExpiresAt: null,
            disabledAt: new Date(),
            disabledByUserId: new Types.ObjectId(actorUserId),
            disabledReason: reason?.trim() || 'Employee deactivated',
          },
        }
      );
      await refreshTokenRepository.revokeAllForUser(String(existing.userId));
    }

    await auditLogRepository.create({
      actorUserId: actorUserId as unknown as never,
      action: 'employee.deactivate',
      entityType: 'Employee',
      entityId: id as unknown as never,
      metadata: {
        employeeCode: existing.employeeCode,
        disabledUserId: existing.userId ? String(existing.userId) : undefined,
        reason: reason?.trim() || 'Employee deactivated',
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    await cacheService.invalidatePattern('ws:dashboard:*');
    return employeeRepository.findByIdWithRelations(id);
  }

  async addDocument(
    id: string,
    doc: { name: string; url: string; mimeType: string; sizeBytes?: number },
    actorUserId: string,
    meta: RequestMeta
  ) {
    const existing = await employeeRepository.findById(id);
    if (!existing) {
      throw new ApiError(404, 'Employee not found');
    }

    await employeeRepository.updateById(id, {
      $push: {
        documents: {
          ...doc,
          uploadedAt: new Date(),
        },
      },
    });

    await auditLogRepository.create({
      actorUserId: actorUserId as unknown as never,
      action: 'employee.document_add',
      entityType: 'Employee',
      entityId: id as unknown as never,
      metadata: { documentName: doc.name },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return employeeRepository.findByIdWithRelations(id);
  }

  async removeDocument(
    id: string,
    docId: string,
    actorUserId: string,
    meta: RequestMeta
  ) {
    const existing = await employeeRepository.findById(id);
    if (!existing) {
      throw new ApiError(404, 'Employee not found');
    }
    if (!Types.ObjectId.isValid(docId)) {
      throw new ApiError(400, 'Invalid document ID');
    }

    await Employee.updateOne(
      { _id: id },
      { $pull: { documents: { _id: new Types.ObjectId(docId) } } }
    );

    await auditLogRepository.create({
      actorUserId: actorUserId as unknown as never,
      action: 'employee.document_remove',
      entityType: 'Employee',
      entityId: id as unknown as never,
      metadata: { docId },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return employeeRepository.findByIdWithRelations(id);
  }
}

export const employeeService = new EmployeeService();
