import { ClientSession, Types } from 'mongoose';
import { PERMISSIONS } from '../config/permissions.js';
import {
  AuditLog,
  Employee,
  EmployeeLeaveBalance,
  LeaveBalanceTransaction,
  LeaveBalanceTransactionType,
  LeaveRequest,
  LeaveType,
} from '../models/index.js';
import { employeeRepository } from '../repositories/employee.repository.js';
import { leaveRequestRepository } from '../repositories/leaveRequest.repository.js';
import { emitToUser } from '../sockets/socket.js';
import { AuthenticatedUser } from '../types/auth.types.js';
import { PaginationOptions } from '../types/pagination.types.js';
import { ApiError } from '../utils/ApiError.js';
import { getOrgDateKey, parseHHmm } from '../utils/orgTime.js';
import { escapeRegex } from '../utils/regex.js';
import { withTransaction } from '../utils/transaction.js';
import { accessService } from './access.service.js';
import { RequestMeta } from './auth.service.js';
import { NotificationInput, notificationService } from './notification.service.js';

type Unit = 'days' | 'hours';

interface LeaveTypeLean {
  _id: Types.ObjectId;
  name: string;
  code: string;
  unit?: Unit;
  defaultDaysPerYear: number;
  carryForwardLimit?: number;
  allowNegativeBalance?: boolean;
  isActive: boolean;
  isPaid?: boolean;
}

interface BalanceLean {
  _id: Types.ObjectId;
  employeeId: Types.ObjectId;
  leaveTypeId: Types.ObjectId | LeaveTypeLean;
  year: number;
  allocatedDays: number;
  usedDays: number;
  pendingDays: number;
  carryForwardDays?: number;
  unit?: Unit;
  updatedAt?: Date;
}

interface LeaveRequestLean {
  _id: Types.ObjectId;
  employeeId: Types.ObjectId;
  leaveTypeId: Types.ObjectId;
  startDate: Date;
  endDate: Date;
  totalDays: number;
  totalHours?: number;
  unit?: Unit;
  startTime?: string;
  endTime?: string;
  balanceYear?: number;
  status: string;
  reviewerId?: Types.ObjectId;
  reviewedByUserId?: Types.ObjectId;
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const unitOf = (lt: { unit?: Unit }): Unit => (lt.unit === 'hours' ? 'hours' : 'days');
const requestQuantity = (req: Pick<LeaveRequestLean, 'unit' | 'totalDays' | 'totalHours'>) =>
  req.unit === 'hours' ? (req.totalHours ?? 0) : req.totalDays;
const requestYear = (req: Pick<LeaveRequestLean, 'balanceYear' | 'startDate'>) =>
  req.balanceYear ?? new Date(req.startDate).getUTCFullYear();
const formatQty = (qty: number, unit: Unit) =>
  `${qty} ${unit === 'hours' ? 'hour(s)' : 'day(s)'}`;

const calculateInclusiveDays = (start: Date, end: Date): number => {
  const startUtc = Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate());
  const endUtc = Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate());
  return Math.floor((endUtc - startUtc) / (1000 * 60 * 60 * 24)) + 1;
};

const LEAVE_TYPE_SELECT = 'name code isPaid defaultDaysPerYear unit carryForwardLimit allowNegativeBalance isActive';

/** Shapes a balance document for API consumers (Available = Allocated + Carry Forward - Used). */
export const serializeBalance = (b: BalanceLean) => {
  const leaveType =
    b.leaveTypeId && typeof b.leaveTypeId === 'object' && 'name' in b.leaveTypeId
      ? (b.leaveTypeId as LeaveTypeLean)
      : null;
  const unit: Unit = leaveType ? unitOf(leaveType) : (b.unit ?? 'days');
  const allocated = b.allocatedDays ?? 0;
  const carryForward = b.carryForwardDays ?? 0;
  const used = b.usedDays ?? 0;
  const pending = b.pendingDays ?? 0;
  const available = round2(allocated + carryForward - used);
  return {
    _id: String(b._id),
    employeeId: String(b.employeeId),
    year: b.year,
    unit,
    allocated,
    carryForward,
    used,
    pending,
    available,
    /** What can still be requested once pending requests are accounted for. */
    bookable: round2(available - pending),
    // Legacy field names kept for backward compatibility.
    allocatedDays: allocated,
    usedDays: used,
    pendingDays: pending,
    carryForwardDays: carryForward,
    leaveTypeId: leaveType
      ? {
          _id: String(leaveType._id),
          name: leaveType.name,
          code: leaveType.code,
          isPaid: leaveType.isPaid ?? true,
          unit,
          allowNegativeBalance: Boolean(leaveType.allowNegativeBalance),
        }
      : null,
    updatedAt: b.updatedAt,
  };
};

export class LeaveService {
  private async resolveEmployeeId(user: AuthenticatedUser): Promise<string> {
    const employeeId = await accessService.resolveEmployeeId(user);
    if (employeeId) return employeeId;
    throw new ApiError(
      400,
      'Your user account is not linked to an employee profile. Contact HR.'
    );
  }

  /**
   * Bumps the version of every balance the employee holds for the year inside
   * the transaction. Concurrent transactions touching the same employee then
   * hit a write conflict and are retried, which serializes balance changes.
   */
  private async lockEmployeeBalances(employeeId: string, year: number, session: ClientSession) {
    await EmployeeLeaveBalance.updateMany(
      { employeeId, year },
      { $inc: { version: 1 } },
      { session }
    );
  }

  private async recordLedger(
    entry: {
      balance: BalanceLean;
      type: LeaveBalanceTransactionType;
      amount: number;
      idempotencyKey: string;
      leaveRequestId?: Types.ObjectId | string;
      actorUserId?: string;
      reason?: string;
    },
    session?: ClientSession
  ) {
    const b = entry.balance;
    await LeaveBalanceTransaction.create(
      [
        {
          employeeId: b.employeeId,
          leaveTypeId:
            typeof b.leaveTypeId === 'object' && '_id' in b.leaveTypeId
              ? b.leaveTypeId._id
              : b.leaveTypeId,
          balanceId: b._id,
          year: b.year,
          leaveRequestId: entry.leaveRequestId,
          type: entry.type,
          unit: b.unit ?? 'days',
          amount: entry.amount,
          balanceAfter: {
            allocated: b.allocatedDays,
            carryForward: b.carryForwardDays ?? 0,
            used: b.usedDays,
            pending: b.pendingDays,
          },
          actorUserId: entry.actorUserId,
          reason: entry.reason,
          idempotencyKey: entry.idempotencyKey,
        },
      ],
      { session }
    );
  }

  /**
   * Makes sure the employee has a balance record for every active leave type in
   * the given year. Idempotent and race-safe (unique index + $setOnInsert).
   * Carry-forward is computed from the previous year's unused balance, capped
   * by the leave type's carryForwardLimit.
   */
  async ensureYearBalances(employeeId: string, year: number) {
    const [leaveTypes, existing] = await Promise.all([
      LeaveType.find({ isActive: true }).lean<LeaveTypeLean[]>(),
      EmployeeLeaveBalance.find({ employeeId, year }, { leaveTypeId: 1 }).lean(),
    ]);
    const existingTypeIds = new Set(existing.map((b) => String(b.leaveTypeId)));

    for (const lt of leaveTypes) {
      if (existingTypeIds.has(String(lt._id))) continue;

      let carryForward = 0;
      const limit = lt.carryForwardLimit ?? 0;
      if (limit > 0) {
        const prev = await EmployeeLeaveBalance.findOne({
          employeeId,
          leaveTypeId: lt._id,
          year: year - 1,
        }).lean<BalanceLean>();
        if (prev) {
          const unused = prev.allocatedDays + (prev.carryForwardDays ?? 0) - prev.usedDays;
          carryForward = round2(Math.min(limit, Math.max(0, unused)));
        }
      }

      try {
        const balance = await EmployeeLeaveBalance.findOneAndUpdate(
          { employeeId, leaveTypeId: lt._id, year },
          {
            $setOnInsert: {
              employeeId,
              leaveTypeId: lt._id,
              year,
              unit: unitOf(lt),
              allocatedDays: lt.defaultDaysPerYear,
              carryForwardDays: carryForward,
              usedDays: 0,
              pendingDays: 0,
              version: 0,
            },
          },
          { upsert: true, returnDocument: 'after' }
        ).lean<BalanceLean>();

        if (balance) {
          const base = `${employeeId}:${String(lt._id)}:${year}`;
          await this.recordLedger({
            balance,
            type: 'allocate',
            amount: lt.defaultDaysPerYear,
            idempotencyKey: `allocate:${base}`,
            reason: 'Annual allocation from leave policy',
          }).catch(() => undefined);
          if (carryForward > 0) {
            await this.recordLedger({
              balance,
              type: 'carry_forward',
              amount: carryForward,
              idempotencyKey: `carry_forward:${base}`,
              reason: `Carried forward from ${year - 1}`,
            }).catch(() => undefined);
          }
        }
      } catch (err) {
        // Another request created the record concurrently: safe to ignore.
        if ((err as { code?: number }).code !== 11000) throw err;
      }
    }

    const balances = await EmployeeLeaveBalance.find({ employeeId, year })
      .populate({ path: 'leaveTypeId', select: LEAVE_TYPE_SELECT })
      .lean<BalanceLean[]>();

    return balances
      .filter((b) => b.leaveTypeId && typeof b.leaveTypeId === 'object' && 'name' in b.leaveTypeId)
      .map(serializeBalance)
      .sort((a, b) => (a.leaveTypeId?.name ?? '').localeCompare(b.leaveTypeId?.name ?? ''));
  }

  async getMyBalances(user: AuthenticatedUser, year = new Date().getUTCFullYear()) {
    const employeeId = await accessService.resolveEmployeeId(user);
    if (!employeeId) return [];
    return this.ensureYearBalances(employeeId, year);
  }

  /** Self, or users holding leave.balance.read, may view an employee's balances. */
  private async assertCanViewEmployeeLeave(user: AuthenticatedUser, employeeId: string) {
    const selfId = await accessService.resolveEmployeeId(user);
    if (selfId === employeeId) return;
    if (accessService.hasPermission(user, PERMISSIONS.LEAVE_BALANCE_READ)) return;
    throw new ApiError(403, 'You are not allowed to view this employee leave information');
  }

  async getEmployeeBalances(user: AuthenticatedUser, employeeId: string, year: number) {
    await this.assertCanViewEmployeeLeave(user, employeeId);
    const exists = await Employee.exists({ _id: employeeId });
    if (!exists) throw new ApiError(404, 'Employee not found');
    return this.ensureYearBalances(employeeId, year);
  }

  async getEmployeeLeaveHistory(
    user: AuthenticatedUser,
    employeeId: string,
    pagination: PaginationOptions,
    filters: { year?: number; leaveTypeId?: string; status?: string }
  ) {
    await this.assertCanViewEmployeeLeave(user, employeeId);
    const query: Record<string, unknown> = { employeeId };
    if (filters.leaveTypeId) query.leaveTypeId = filters.leaveTypeId;
    if (filters.status) query.status = filters.status;
    if (filters.year) {
      query.startDate = {
        $gte: new Date(Date.UTC(filters.year, 0, 1)),
        $lt: new Date(Date.UTC(filters.year + 1, 0, 1)),
      };
    }
    return leaveRequestRepository.findPaginatedWithRelations(query, pagination);
  }

  /** Rejects requests that overlap an existing pending/approved request. */
  private async assertNoOverlap(
    params: {
      employeeId: string;
      startDate: Date;
      endDate: Date;
      unit: Unit;
      startTime?: string;
      endTime?: string;
      excludeId?: string;
      statuses?: string[];
    },
    session: ClientSession
  ) {
    const filter: Record<string, unknown> = {
      employeeId: params.employeeId,
      status: { $in: params.statuses ?? ['pending', 'approved'] },
      startDate: { $lte: params.endDate },
      endDate: { $gte: params.startDate },
    };
    if (params.excludeId) filter._id = { $ne: params.excludeId };

    const candidates = await LeaveRequest.find(filter)
      .session(session)
      .lean<LeaveRequestLean[]>();

    for (const c of candidates) {
      const cUnit = c.unit ?? 'days';
      if (params.unit === 'days' || cUnit === 'days') {
        throw new ApiError(
          409,
          'There is already a pending or approved leave overlapping these dates'
        );
      }
      // Both hourly: overlap only when the time windows intersect.
      const s = parseHHmm(params.startTime ?? '') ?? 0;
      const e = parseHHmm(params.endTime ?? '') ?? 0;
      const cs = parseHHmm(c.startTime ?? '') ?? 0;
      const ce = parseHHmm(c.endTime ?? '') ?? 0;
      if (s < ce && cs < e) {
        throw new ApiError(
          409,
          `There is already a permission request between ${c.startTime} and ${c.endTime} on this date`
        );
      }
    }
  }

  private async resolveUserIdForEmployee(employeeId?: unknown): Promise<string | undefined> {
    if (!employeeId) return undefined;
    const map = await accessService.employeeIdsToUserIds([String(employeeId)]);
    return map.get(String(employeeId));
  }

  async submitLeaveRequest(
    user: AuthenticatedUser,
    input: {
      leaveTypeId: string;
      startDate: Date;
      endDate?: Date;
      startTime?: string;
      endTime?: string;
      reason: string;
    },
    meta: RequestMeta
  ) {
    const employeeId = await this.resolveEmployeeId(user);
    const leaveType = await LeaveType.findById(input.leaveTypeId).lean<LeaveTypeLean>();
    if (!leaveType || !leaveType.isActive) {
      throw new ApiError(400, 'Selected leave type is invalid or inactive');
    }

    const unit = unitOf(leaveType);
    const startDate = input.startDate;
    let endDate = input.endDate ?? input.startDate;
    let totalDays = 0;
    let totalHours: number | undefined;

    if (unit === 'hours') {
      const startMin = parseHHmm(input.startTime ?? '');
      const endMin = parseHHmm(input.endTime ?? '');
      if (startMin === null || endMin === null) {
        throw new ApiError(400, 'Start time and end time (HH:mm) are required for permission requests');
      }
      if (endMin <= startMin) {
        throw new ApiError(400, 'End time must be after start time');
      }
      totalHours = round2((endMin - startMin) / 60);
      if (totalHours < 0.25) {
        throw new ApiError(400, 'Permission must be at least 15 minutes');
      }
      endDate = startDate; // Permission is always within a single day.
    } else {
      if (endDate < startDate) {
        throw new ApiError(400, 'End date cannot be earlier than start date');
      }
      if (endDate.getUTCFullYear() !== startDate.getUTCFullYear()) {
        throw new ApiError(
          400,
          'A leave request cannot span two leave years. Submit separate requests for each year.'
        );
      }
      totalDays = calculateInclusiveDays(startDate, endDate);
    }

    const quantity = unit === 'hours' ? (totalHours ?? 0) : totalDays;
    const year = startDate.getUTCFullYear();
    await this.ensureYearBalances(employeeId, year);

    const employee = await Employee.findById(employeeId, {
      firstName: 1,
      lastName: 1,
      reportingManagerId: 1,
    }).lean();
    const managerUserId = await this.resolveUserIdForEmployee(employee?.reportingManagerId);

    const { created, notifications } = await withTransaction(async (session) => {
      await this.lockEmployeeBalances(employeeId, year, session);
      await this.assertNoOverlap(
        {
          employeeId,
          startDate,
          endDate,
          unit,
          startTime: input.startTime,
          endTime: input.endTime,
        },
        session
      );

      const balance = await EmployeeLeaveBalance.findOne({
        employeeId,
        leaveTypeId: input.leaveTypeId,
        year,
      })
        .session(session)
        .lean<BalanceLean>();
      if (!balance) {
        throw new ApiError(400, 'Leave balance record not found for this year');
      }

      const available = balance.allocatedDays + (balance.carryForwardDays ?? 0) - balance.usedDays;
      const bookable = round2(available - balance.pendingDays);
      if (!leaveType.allowNegativeBalance && bookable < quantity) {
        throw new ApiError(
          400,
          `Insufficient ${leaveType.name} balance. Available: ${formatQty(round2(available), unit)}` +
            (balance.pendingDays > 0 ? ` (${formatQty(balance.pendingDays, unit)} pending approval)` : '') +
            `, requested: ${formatQty(quantity, unit)}`
        );
      }

      const [request] = await LeaveRequest.create(
        [
          {
            employeeId,
            leaveTypeId: input.leaveTypeId,
            startDate,
            endDate,
            totalDays,
            totalHours,
            unit,
            startTime: unit === 'hours' ? input.startTime : undefined,
            endTime: unit === 'hours' ? input.endTime : undefined,
            balanceYear: year,
            reason: input.reason,
            status: 'pending',
          },
        ],
        { session }
      );

      // Pending is tracked separately and does NOT reduce the approved balance.
      const updatedBalance = await EmployeeLeaveBalance.findOneAndUpdate(
        { _id: balance._id },
        { $inc: { pendingDays: quantity } },
        { session, returnDocument: 'after' }
      ).lean<BalanceLean>();

      await this.recordLedger(
        {
          balance: updatedBalance!,
          type: 'reserve',
          amount: quantity,
          idempotencyKey: `reserve:${String(request._id)}`,
          leaveRequestId: request._id,
          actorUserId: user.userId,
          reason: 'Leave request submitted (pending approval)',
        },
        session
      );

      await AuditLog.create(
        [
          {
            actorUserId: user.userId,
            action: 'leave.submit',
            entityType: 'LeaveRequest',
            entityId: request._id,
            metadata: { quantity, unit, leaveTypeId: input.leaveTypeId },
            ipAddress: meta.ipAddress,
            userAgent: meta.userAgent,
          },
        ],
        { session }
      );

      const notifs =
        managerUserId && managerUserId !== user.userId
          ? await notificationService.createInSession(
              [
                {
                  recipientUserId: managerUserId,
                  title: 'Leave Request Submitted',
                  message: `${employee?.firstName ?? ''} ${employee?.lastName ?? ''} requested ${formatQty(quantity, unit)} of ${leaveType.name}.`,
                  type: 'leave_submitted',
                  entityType: 'LeaveRequest',
                  entityId: String(request._id),
                  actionUrl: '/attendance?tab=leave',
                  actionLabel: 'Review',
                },
              ],
              session
            )
          : [];

      return { created: request, notifications: notifs };
    });

    await notificationService.emitCreated(notifications);
    emitToUser(user.userId, 'leave:balance_updated', { employeeId, year });
    return created;
  }

  async reviewLeaveRequest(
    requestId: string,
    decision: 'approved' | 'rejected',
    reviewer: AuthenticatedUser,
    comment: string | undefined,
    meta: RequestMeta
  ) {
    const reviewerEmployeeId = await accessService.resolveEmployeeId(reviewer);
    const existing = await LeaveRequest.findById(requestId).lean<LeaveRequestLean>();
    if (!existing) {
      throw new ApiError(404, 'Leave request not found');
    }
    if (existing.status !== 'pending') {
      throw new ApiError(409, 'Leave request has already been processed');
    }
    if (
      reviewerEmployeeId &&
      String(existing.employeeId) === reviewerEmployeeId &&
      !accessService.hasPermission(reviewer, PERMISSIONS.LEAVE_BALANCE_MANAGE)
    ) {
      throw new ApiError(403, 'You cannot review your own leave request');
    }

    const leaveType = await LeaveType.findById(existing.leaveTypeId).lean<LeaveTypeLean>();
    const unit: Unit = existing.unit ?? (leaveType ? unitOf(leaveType) : 'days');
    const quantity = requestQuantity({ ...existing, unit });
    const year = requestYear(existing);
    const employeeId = String(existing.employeeId);
    await this.ensureYearBalances(employeeId, year);
    const employeeUserId = await this.resolveUserIdForEmployee(existing.employeeId);

    const { updatedRequest, notifications } = await withTransaction(async (session) => {
      await this.lockEmployeeBalances(employeeId, year, session);

      // Conditional transition: only one reviewer can move a request out of pending.
      const updated = await LeaveRequest.findOneAndUpdate(
        { _id: requestId, status: 'pending' },
        {
          $set: {
            status: decision,
            reviewerId: reviewerEmployeeId,
            reviewedByUserId: reviewer.userId,
            reviewedAt: new Date(),
            reviewComment: comment,
          },
        },
        { returnDocument: 'after', session }
      ).lean<LeaveRequestLean>();

      if (!updated) {
        throw new ApiError(409, 'Leave request not found or has already been processed');
      }

      const balance = await EmployeeLeaveBalance.findOne({
        employeeId,
        leaveTypeId: existing.leaveTypeId,
        year,
      })
        .session(session)
        .lean<BalanceLean>();
      if (!balance) {
        throw new ApiError(400, 'Leave balance record not found for this year');
      }
      const pendingRelease = Math.min(quantity, balance.pendingDays);

      if (decision === 'approved') {
        await this.assertNoOverlap(
          {
            employeeId,
            startDate: existing.startDate,
            endDate: existing.endDate,
            unit,
            startTime: existing.startTime,
            endTime: existing.endTime,
            excludeId: requestId,
            statuses: ['approved'],
          },
          session
        );

        const available = balance.allocatedDays + (balance.carryForwardDays ?? 0) - balance.usedDays;
        if (!leaveType?.allowNegativeBalance && available < quantity) {
          throw new ApiError(
            400,
            `Insufficient balance to approve. Available: ${formatQty(round2(available), unit)}, requested: ${formatQty(quantity, unit)}`
          );
        }

        const after = await EmployeeLeaveBalance.findOneAndUpdate(
          { _id: balance._id },
          { $inc: { usedDays: quantity, pendingDays: -pendingRelease } },
          { session, returnDocument: 'after' }
        ).lean<BalanceLean>();

        // Unique idempotency key makes a second deduction for the same request impossible.
        await this.recordLedger(
          {
            balance: after!,
            type: 'deduct',
            amount: -quantity,
            idempotencyKey: `deduct:${requestId}`,
            leaveRequestId: existing._id,
            actorUserId: reviewer.userId,
            reason: comment || 'Leave approved',
          },
          session
        );
      } else {
        const after = await EmployeeLeaveBalance.findOneAndUpdate(
          { _id: balance._id },
          { $inc: { pendingDays: -pendingRelease } },
          { session, returnDocument: 'after' }
        ).lean<BalanceLean>();
        await this.recordLedger(
          {
            balance: after!,
            type: 'release',
            amount: pendingRelease,
            idempotencyKey: `release:${requestId}`,
            leaveRequestId: existing._id,
            actorUserId: reviewer.userId,
            reason: comment || 'Leave rejected',
          },
          session
        );
      }

      const notifs: NotificationInput[] = [];
      if (employeeUserId) {
        notifs.push({
          recipientUserId: employeeUserId,
          title: `Leave Request ${decision === 'approved' ? 'Approved' : 'Rejected'}`,
          message: `Your ${leaveType?.name ?? 'leave'} request for ${formatQty(quantity, unit)} was ${decision} by ${reviewer.firstName} ${reviewer.lastName}.${comment ? ` Note: ${comment}` : ''}`,
          type: decision === 'approved' ? 'leave_approved' : 'leave_rejected',
          entityType: 'LeaveRequest',
          entityId: requestId,
          actionUrl: '/profile',
          actionLabel: 'View Balance',
        });
      }
      const created = await notificationService.createInSession(notifs, session);

      await AuditLog.create(
        [
          {
            actorUserId: reviewer.userId,
            action: `leave.${decision}`,
            entityType: 'LeaveRequest',
            entityId: existing._id,
            metadata: { quantity, unit, comment },
            ipAddress: meta.ipAddress,
            userAgent: meta.userAgent,
          },
        ],
        { session }
      );

      return { updatedRequest: updated, notifications: created };
    });

    // Real-time delivery only after the transaction has committed.
    await notificationService.emitCreated(notifications);
    if (employeeUserId) {
      emitToUser(employeeUserId, 'leave:updated', updatedRequest);
      emitToUser(employeeUserId, 'leave:balance_updated', { employeeId, year });
    }
    return updatedRequest;
  }

  /**
   * Cancellation policy:
   *  - Pending requests can be cancelled by the employee (pending reservation released).
   *  - Approved requests can be cancelled by the employee or an approver only
   *    before the leave start date (org timezone); the used balance is restored.
   */
  async cancelLeaveRequest(
    requestId: string,
    user: AuthenticatedUser,
    reason: string | undefined,
    meta: RequestMeta
  ) {
    const selfEmployeeId = await accessService.resolveEmployeeId(user);
    const existing = await LeaveRequest.findById(requestId).lean<LeaveRequestLean>();
    const isOwner = Boolean(existing && selfEmployeeId === String(existing.employeeId));
    const isApprover = accessService.hasPermission(user, PERMISSIONS.LEAVE_APPROVE);

    if (!existing || (!isOwner && !isApprover)) {
      throw new ApiError(404, 'Leave request not found for your account');
    }

    if (existing.status === 'pending') {
      if (!isOwner) {
        throw new ApiError(400, 'Pending requests of other employees should be rejected, not cancelled');
      }
    } else if (existing.status === 'approved') {
      const startKey = new Date(existing.startDate).toISOString().slice(0, 10);
      if (startKey <= getOrgDateKey()) {
        throw new ApiError(
          400,
          'Approved leave that has already started cannot be cancelled. Contact HR for adjustments.'
        );
      }
    } else {
      throw new ApiError(409, `A ${existing.status} leave request cannot be cancelled`);
    }

    const leaveType = await LeaveType.findById(existing.leaveTypeId).lean<LeaveTypeLean>();
    const unit: Unit = existing.unit ?? (leaveType ? unitOf(leaveType) : 'days');
    const quantity = requestQuantity({ ...existing, unit });
    const year = requestYear(existing);
    const employeeId = String(existing.employeeId);
    const previousStatus = existing.status;
    const employeeUserId = await this.resolveUserIdForEmployee(existing.employeeId);
    const reviewerUserId = existing.reviewedByUserId
      ? String(existing.reviewedByUserId)
      : await this.resolveUserIdForEmployee(existing.reviewerId);

    const { updated, notifications } = await withTransaction(async (session) => {
      await this.lockEmployeeBalances(employeeId, year, session);

      const cancelled = await LeaveRequest.findOneAndUpdate(
        { _id: requestId, status: previousStatus },
        {
          $set: {
            status: 'cancelled',
            cancelledAt: new Date(),
            cancelledByUserId: user.userId,
            cancellationReason: reason,
          },
        },
        { returnDocument: 'after', session }
      ).lean<LeaveRequestLean>();
      if (!cancelled) {
        throw new ApiError(409, 'Leave request was modified by someone else. Refresh and try again.');
      }

      const balance = await EmployeeLeaveBalance.findOne({
        employeeId,
        leaveTypeId: existing.leaveTypeId,
        year,
      })
        .session(session)
        .lean<BalanceLean>();

      if (balance) {
        if (previousStatus === 'pending') {
          const release = Math.min(quantity, balance.pendingDays);
          const after = await EmployeeLeaveBalance.findOneAndUpdate(
            { _id: balance._id },
            { $inc: { pendingDays: -release } },
            { session, returnDocument: 'after' }
          ).lean<BalanceLean>();
          await this.recordLedger(
            {
              balance: after!,
              type: 'release',
              amount: release,
              idempotencyKey: `release:${requestId}`,
              leaveRequestId: existing._id,
              actorUserId: user.userId,
              reason: reason || 'Pending request cancelled',
            },
            session
          );
        } else {
          const restore = Math.min(quantity, balance.usedDays);
          const after = await EmployeeLeaveBalance.findOneAndUpdate(
            { _id: balance._id },
            { $inc: { usedDays: -restore } },
            { session, returnDocument: 'after' }
          ).lean<BalanceLean>();
          await this.recordLedger(
            {
              balance: after!,
              type: 'restore',
              amount: restore,
              idempotencyKey: `restore:${requestId}`,
              leaveRequestId: existing._id,
              actorUserId: user.userId,
              reason: reason || 'Approved leave cancelled before start date',
            },
            session
          );
        }
      }

      const notifs: NotificationInput[] = [];
      if (!isOwner && employeeUserId) {
        notifs.push({
          recipientUserId: employeeUserId,
          title: 'Leave Cancelled',
          message: `Your approved ${leaveType?.name ?? 'leave'} (${formatQty(quantity, unit)}) was cancelled by ${user.firstName} ${user.lastName}. The balance has been restored.`,
          type: 'leave_cancelled',
          entityType: 'LeaveRequest',
          entityId: requestId,
          actionUrl: '/profile',
          actionLabel: 'View Balance',
        });
      } else if (isOwner && previousStatus === 'approved' && reviewerUserId && reviewerUserId !== user.userId) {
        notifs.push({
          recipientUserId: reviewerUserId,
          title: 'Approved Leave Cancelled',
          message: `${user.firstName} ${user.lastName} cancelled an approved ${leaveType?.name ?? 'leave'} (${formatQty(quantity, unit)}).`,
          type: 'leave_cancelled',
          entityType: 'LeaveRequest',
          entityId: requestId,
          actionUrl: '/attendance?tab=leave',
          actionLabel: 'View',
        });
      }
      const createdNotifs = await notificationService.createInSession(notifs, session);

      await AuditLog.create(
        [
          {
            actorUserId: user.userId,
            action: 'leave.cancel',
            entityType: 'LeaveRequest',
            entityId: existing._id,
            metadata: { previousStatus, quantity, unit, reason },
            ipAddress: meta.ipAddress,
            userAgent: meta.userAgent,
          },
        ],
        { session }
      );

      return { updated: cancelled, notifications: createdNotifs };
    });

    await notificationService.emitCreated(notifications);
    if (employeeUserId) {
      emitToUser(employeeUserId, 'leave:updated', updated);
      emitToUser(employeeUserId, 'leave:balance_updated', { employeeId, year });
    }
    return updated;
  }

  /** HR adjustment of allocation / carry-forward. Recorded in the ledger and audit log. */
  async adjustBalance(
    balanceId: string,
    input: { allocated?: number; carryForward?: number; reason: string },
    actor: AuthenticatedUser,
    meta: RequestMeta
  ) {
    const current = await EmployeeLeaveBalance.findById(balanceId)
      .populate({ path: 'leaveTypeId', select: LEAVE_TYPE_SELECT })
      .lean<BalanceLean>();
    if (!current) throw new ApiError(404, 'Leave balance not found');
    const leaveType = current.leaveTypeId as LeaveTypeLean;

    const nextAllocated = input.allocated ?? current.allocatedDays;
    const nextCarry = input.carryForward ?? current.carryForwardDays ?? 0;
    if (
      !leaveType?.allowNegativeBalance &&
      nextAllocated + nextCarry < current.usedDays + current.pendingDays
    ) {
      throw new ApiError(
        400,
        `Allocation cannot be lower than used + pending (${current.usedDays + current.pendingDays})`
      );
    }

    const result = await withTransaction(async (session) => {
      await this.lockEmployeeBalances(String(current.employeeId), current.year, session);
      const after = await EmployeeLeaveBalance.findOneAndUpdate(
        { _id: balanceId },
        { $set: { allocatedDays: nextAllocated, carryForwardDays: nextCarry } },
        { session, returnDocument: 'after' }
      )
        .populate({ path: 'leaveTypeId', select: LEAVE_TYPE_SELECT })
        .lean<BalanceLean>();
      const delta =
        nextAllocated - current.allocatedDays + (nextCarry - (current.carryForwardDays ?? 0));
      await this.recordLedger(
        {
          balance: after!,
          type: 'adjust',
          amount: round2(delta),
          idempotencyKey: `adjust:${balanceId}:${new Types.ObjectId().toHexString()}`,
          actorUserId: actor.userId,
          reason: input.reason,
        },
        session
      );
      await AuditLog.create(
        [
          {
            actorUserId: actor.userId,
            action: 'leave.balance_adjust',
            entityType: 'EmployeeLeaveBalance',
            entityId: current._id,
            metadata: {
              employeeId: String(current.employeeId),
              before: { allocated: current.allocatedDays, carryForward: current.carryForwardDays ?? 0 },
              after: { allocated: nextAllocated, carryForward: nextCarry },
              reason: input.reason,
            },
            ipAddress: meta.ipAddress,
            userAgent: meta.userAgent,
          },
        ],
        { session }
      );
      return after!;
    });

    const employeeUserId = await this.resolveUserIdForEmployee(current.employeeId);
    if (employeeUserId) {
      emitToUser(employeeUserId, 'leave:balance_updated', {
        employeeId: String(current.employeeId),
        year: current.year,
      });
    }
    return serializeBalance(result);
  }

  async getBalanceTransactions(user: AuthenticatedUser, balanceId: string) {
    const balance = await EmployeeLeaveBalance.findById(balanceId, { employeeId: 1 }).lean();
    if (!balance) throw new ApiError(404, 'Leave balance not found');
    await this.assertCanViewEmployeeLeave(user, String(balance.employeeId));
    return LeaveBalanceTransaction.find({ balanceId })
      .sort({ createdAt: -1 })
      .limit(100)
      .populate({ path: 'actorUserId', select: 'firstName lastName' })
      .lean();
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
      year?: number;
    }
  ) {
    const canApprove = user.permissions.includes(PERMISSIONS.LEAVE_APPROVE);
    const query: Record<string, unknown> = {};

    if (!canApprove) {
      query.employeeId = await this.resolveEmployeeId(user);
    } else if (filters.employeeId) {
      query.employeeId = filters.employeeId;
    }

    if (filters.leaveTypeId) query.leaveTypeId = filters.leaveTypeId;
    if (filters.status) query.status = filters.status;

    const and: Record<string, unknown>[] = [];
    if (filters.dateFrom) and.push({ endDate: { $gte: new Date(filters.dateFrom) } });
    if (filters.dateTo) and.push({ startDate: { $lte: new Date(filters.dateTo) } });
    if (filters.year) {
      and.push({
        startDate: {
          $gte: new Date(Date.UTC(filters.year, 0, 1)),
          $lt: new Date(Date.UTC(filters.year + 1, 0, 1)),
        },
      });
    }

    if (pagination.search) {
      const pattern = escapeRegex(pagination.search);
      if (canApprove && !filters.employeeId) {
        const matchingEmployees = await employeeRepository.findMany({
          $or: [
            { firstName: { $regex: pattern, $options: 'i' } },
            { lastName: { $regex: pattern, $options: 'i' } },
            { employeeCode: { $regex: pattern, $options: 'i' } },
          ],
        });
        and.push({
          $or: [
            { reason: { $regex: pattern, $options: 'i' } },
            { employeeId: { $in: matchingEmployees.map((e) => e._id) } },
          ],
        });
      } else {
        and.push({ reason: { $regex: pattern, $options: 'i' } });
      }
    }
    if (and.length > 0) query.$and = and;

    return leaveRequestRepository.findPaginatedWithRelations(query, pagination);
  }
}

export const leaveService = new LeaveService();
