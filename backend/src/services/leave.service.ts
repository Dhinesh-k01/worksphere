import {
  AuditLog,
  EmployeeLeaveBalance,
  LeaveRequest,
  Notification,
} from '../models/index.js';
import { employeeRepository } from '../repositories/employee.repository.js';
import { leaveBalanceRepository } from '../repositories/leaveBalance.repository.js';
import { leaveRequestRepository } from '../repositories/leaveRequest.repository.js';
import { leaveTypeRepository } from '../repositories/leaveType.repository.js';
import { emitToUser } from '../sockets/socket.js';
import { AuthenticatedUser } from '../types/auth.types.js';
import { PaginationOptions } from '../types/pagination.types.js';
import { ApiError } from '../utils/ApiError.js';
import { withTransaction } from '../utils/transaction.js';
import { RequestMeta } from './auth.service.js';

const calculateInclusiveDays = (start: Date, end: Date): number => {
  const startUtc = Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate());
  const endUtc = Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate());
  return Math.floor((endUtc - startUtc) / (1000 * 60 * 60 * 24)) + 1;
};

export class LeaveService {
  private async resolveEmployeeId(user: AuthenticatedUser): Promise<string> {
    if (user.employeeId) return user.employeeId;
    const emp = await employeeRepository.findOne({ email: user.email });
    if (emp) return String(emp._id);
    throw new ApiError(
      400,
      'Your user account is not linked to an employee profile. Contact HR.'
    );
  }

  async ensureYearBalances(employeeId: string, year: number) {
    const existing = await leaveBalanceRepository.findByEmployeeAndYear(employeeId, year);
    if (existing.length > 0) return existing;

    const leaveTypes = await leaveTypeRepository.findMany({ isActive: true });
    for (const lt of leaveTypes) {
      await EmployeeLeaveBalance.updateOne(
        { employeeId, leaveTypeId: lt._id as unknown as string, year },
        {
          $setOnInsert: {
            employeeId,
            leaveTypeId: lt._id as unknown as string,
            year,
            allocatedDays: lt.defaultDaysPerYear as number,
            usedDays: 0,
            pendingDays: 0,
          },
        },
        { upsert: true }
      );
    }

    return leaveBalanceRepository.findByEmployeeAndYear(employeeId, year);
  }

  async getMyBalances(user: AuthenticatedUser, year = new Date().getFullYear()) {
    try {
      const employeeId = await this.resolveEmployeeId(user);
      return this.ensureYearBalances(employeeId, year);
    } catch {
      return [];
    }
  }

  async submitLeaveRequest(
    user: AuthenticatedUser,
    input: {
      leaveTypeId: string;
      startDate: Date;
      endDate: Date;
      reason: string;
    },
    meta: RequestMeta
  ) {
    if (input.endDate < input.startDate) {
      throw new ApiError(400, 'End date cannot be earlier than start date');
    }

    const employeeId = await this.resolveEmployeeId(user);
    const leaveType = await leaveTypeRepository.findById(input.leaveTypeId);
    if (!leaveType || !leaveType.isActive) {
      throw new ApiError(400, 'Selected leave type is invalid or inactive');
    }

    const totalDays = calculateInclusiveDays(input.startDate, input.endDate);
    const year = input.startDate.getUTCFullYear();
    await this.ensureYearBalances(employeeId, year);

    return withTransaction(async (session) => {
      const overlapping = await LeaveRequest.exists({
        employeeId,
        status: { $in: ['pending', 'approved'] },
        startDate: { $lte: input.endDate },
        endDate: { $gte: input.startDate },
      }).session(session);

      if (overlapping) {
        throw new ApiError(
          409,
          'You already have a pending or approved leave overlapping these dates'
        );
      }

      const balance = await EmployeeLeaveBalance.findOne({
        employeeId,
        leaveTypeId: input.leaveTypeId,
        year,
      }).session(session);

      if (!balance) {
        throw new ApiError(400, 'Leave balance record not found for this year');
      }

      const available = balance.allocatedDays - balance.usedDays - balance.pendingDays;
      if (available < totalDays) {
        throw new ApiError(
          400,
          `Insufficient leave balance. Available: ${available} day(s), Requested: ${totalDays} day(s)`
        );
      }

      balance.pendingDays += totalDays;
      await balance.save({ session });

      const [created] = await LeaveRequest.create(
        [
          {
            employeeId,
            leaveTypeId: input.leaveTypeId,
            startDate: input.startDate,
            endDate: input.endDate,
            totalDays,
            reason: input.reason,
            status: 'pending',
          },
        ],
        { session }
      );

      await AuditLog.create(
        [
          {
            actorUserId: user.userId,
            action: 'leave.submit',
            entityType: 'LeaveRequest',
            entityId: created._id,
            metadata: { totalDays, leaveTypeId: input.leaveTypeId },
            ipAddress: meta.ipAddress,
            userAgent: meta.userAgent,
          },
        ],
        { session }
      );

      return created;
    });
  }

  async reviewLeaveRequest(
    requestId: string,
    decision: 'approved' | 'rejected',
    reviewer: AuthenticatedUser,
    comment: string | undefined,
    meta: RequestMeta
  ) {
    let reviewerEmployeeId: string | undefined;
    try {
      reviewerEmployeeId = await this.resolveEmployeeId(reviewer);
    } catch {
      reviewerEmployeeId = undefined;
    }

    return withTransaction(async (session) => {
      // Atomic conditional update prevents concurrent double-approval/rejection
      const updatedRequest = await LeaveRequest.findOneAndUpdate(
        { _id: requestId, status: 'pending' },
        {
          $set: {
            status: decision,
            reviewerId: reviewerEmployeeId,
            reviewedAt: new Date(),
            reviewComment: comment,
          },
        },
        { returnDocument: 'after', session }
      );

      if (!updatedRequest) {
        throw new ApiError(
          409,
          'Leave request not found or has already been processed'
        );
      }

      const year = updatedRequest.startDate.getUTCFullYear();
      const balance = await EmployeeLeaveBalance.findOne({
        employeeId: updatedRequest.employeeId,
        leaveTypeId: updatedRequest.leaveTypeId,
        year,
      }).session(session);

      if (balance) {
        balance.pendingDays = Math.max(0, balance.pendingDays - updatedRequest.totalDays);
        if (decision === 'approved') {
          balance.usedDays += updatedRequest.totalDays;
        }
        await balance.save({ session });
      }

      // Notify employee if linked to a User account
      const employeeDoc = await employeeRepository.findById(
        String(updatedRequest.employeeId),
        { session }
      );
      if (employeeDoc?.userId) {
        const targetUserId = String(employeeDoc.userId);
        const [notif] = await Notification.create(
          [
            {
              recipientUserId: targetUserId,
              title: `Leave Request ${decision === 'approved' ? 'Approved' : 'Rejected'}`,
              message: `Your leave request for ${updatedRequest.totalDays} day(s) was ${decision}.${comment ? ` Note: ${comment}` : ''}`,
              type: decision === 'approved' ? 'leave_approved' : 'leave_rejected',
              entityType: 'LeaveRequest',
              entityId: updatedRequest._id,
            },
          ],
          { session }
        );
        emitToUser(targetUserId, 'notification:new', notif);
        emitToUser(targetUserId, 'leave:updated', updatedRequest);
      }

      await AuditLog.create(
        [
          {
            actorUserId: reviewer.userId,
            action: `leave.${decision}`,
            entityType: 'LeaveRequest',
            entityId: updatedRequest._id,
            metadata: { totalDays: updatedRequest.totalDays, comment },
            ipAddress: meta.ipAddress,
            userAgent: meta.userAgent,
          },
        ],
        { session }
      );

      return updatedRequest;
    });
  }

  async cancelLeaveRequest(
    requestId: string,
    user: AuthenticatedUser,
    meta: RequestMeta
  ) {
    const employeeId = await this.resolveEmployeeId(user);

    return withTransaction(async (session) => {
      const updated = await LeaveRequest.findOneAndUpdate(
        { _id: requestId, employeeId, status: 'pending' },
        {
          $set: {
            status: 'cancelled',
            cancelledAt: new Date(),
          },
        },
        { returnDocument: 'after', session }
      );

      if (!updated) {
        throw new ApiError(
          404,
          'Pending leave request not found for your account'
        );
      }

      const year = updated.startDate.getUTCFullYear();
      await EmployeeLeaveBalance.updateOne(
        { employeeId, leaveTypeId: updated.leaveTypeId, year },
        { $inc: { pendingDays: -updated.totalDays } },
        { session }
      );

      await AuditLog.create(
        [
          {
            actorUserId: user.userId,
            action: 'leave.cancel',
            entityType: 'LeaveRequest',
            entityId: updated._id,
            ipAddress: meta.ipAddress,
            userAgent: meta.userAgent,
          },
        ],
        { session }
      );

      return updated;
    });
  }

  async listLeaveRequests(
    user: AuthenticatedUser,
    pagination: PaginationOptions,
    filters: {
      employeeId?: string;
      leaveTypeId?: string;
      status?: string;
      dateFrom?: string;
      dateTo?: string;
    }
  ) {
    const canApprove = user.permissions.includes('leave.approve');
    const query: Record<string, unknown> = {};

    if (!canApprove) {
      query.employeeId = await this.resolveEmployeeId(user);
    } else if (filters.employeeId) {
      query.employeeId = filters.employeeId;
    }

    if (filters.leaveTypeId) {
      query.leaveTypeId = filters.leaveTypeId;
    }
    if (filters.status) {
      query.status = filters.status;
    }
    if (filters.dateFrom) {
      query.endDate = { $gte: new Date(filters.dateFrom) };
    }
    if (filters.dateTo) {
      query.startDate = { $lte: new Date(filters.dateTo) };
    }
    if (pagination.search) {
      if (canApprove && !filters.employeeId) {
        const matchingEmployees = await employeeRepository.findMany({
          $or: [
            { firstName: { $regex: pagination.search, $options: 'i' } },
            { lastName: { $regex: pagination.search, $options: 'i' } },
            { employeeCode: { $regex: pagination.search, $options: 'i' } },
          ],
        });
        query.$or = [
          { reason: { $regex: pagination.search, $options: 'i' } },
          { employeeId: { $in: matchingEmployees.map((e) => e._id) } },
        ];
      } else {
        query.reason = { $regex: pagination.search, $options: 'i' };
      }
    }

    return leaveRequestRepository.findPaginatedWithRelations(query, pagination);
  }
}

export const leaveService = new LeaveService();
