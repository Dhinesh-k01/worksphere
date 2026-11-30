import { Types } from 'mongoose';
import {
  ConfigurationAuditLog,
  Employee,
  EmployeeLeaveBalance,
  LeaveBalanceTransaction,
  LeaveType,
} from '../models/index.js';
import { withTransaction } from '../utils/transaction.js';
import { settingsService } from './settings.service.js';

const round2 = (n: number) => Math.round(n * 100) / 100;

export class LeaveAccrualService {
  /**
   * Idempotent monthly/quarterly/annual leave accrual.
   * Uses unique idempotencyKey `accrual:<year>-<month>:<employeeId>:<leaveTypeId>`
   * so re-running never double-credits.
   */
  async runAccrual(input: {
    year: number;
    month: number; // 1-12
    leaveTypeId?: string;
    dryRun?: boolean;
    actorUserId?: string;
    reason?: string;
  }) {
    const { year, month, leaveTypeId, dryRun = false, actorUserId, reason } = input;
    const leaveYearSettings = await settingsService.getLeaveYearSettings();
    const periodKey = `${year}-${String(month).padStart(2, '0')}`;
    const periodEnd = new Date(Date.UTC(year, month, 0, 23, 59, 59, 999));

    const typeFilter: Record<string, unknown> = {
      isActive: true,
      accrualMethod: { $in: ['monthly', 'quarterly', 'annual'] },
    };
    if (leaveTypeId) {
      typeFilter._id = new Types.ObjectId(leaveTypeId);
    }
    const leaveTypes = await LeaveType.find(typeFilter).lean();
    const employees = await Employee.find(
      { employmentStatus: { $in: ['active', 'on_leave'] } },
      { _id: 1, firstName: 1, lastName: 1, employeeCode: 1, joiningDate: 1 }
    ).lean();

    let creditedCount = 0;
    let skippedCount = 0;
    const previewItems: Array<{
      employeeId: string;
      employeeName: string;
      leaveTypeName: string;
      amount: number;
      unit: string;
      status: 'credited' | 'already_credited' | 'capped' | 'not_due';
    }> = [];

    for (const lt of leaveTypes) {
      if (lt.effectiveStartDate && new Date(lt.effectiveStartDate) > periodEnd) continue;
      if (lt.effectiveEndDate && new Date(lt.effectiveEndDate) < new Date(Date.UTC(year, month - 1, 1))) continue;

      let creditAmount = 0;
      let txType: 'monthly_credit' | 'annual_credit' = 'monthly_credit';
      if (lt.accrualMethod === 'monthly') {
        creditAmount =
          lt.monthlyAllocation > 0
            ? lt.monthlyAllocation
            : round2(lt.defaultDaysPerYear / 12);
        txType = 'monthly_credit';
      } else if (lt.accrualMethod === 'quarterly') {
        if ((month - 1) % 3 !== 0) continue;
        creditAmount = round2(lt.defaultDaysPerYear / 4);
        txType = 'monthly_credit';
      } else if (lt.accrualMethod === 'annual') {
        if (month !== leaveYearSettings.startMonth) continue;
        creditAmount = lt.defaultDaysPerYear;
        txType = 'annual_credit';
      }
      if (creditAmount <= 0) continue;

      for (const emp of employees) {
        if (emp.joiningDate && new Date(emp.joiningDate) > periodEnd) {
          skippedCount += 1;
          continue;
        }

        const empId = String(emp._id);
        const ltId = String(lt._id);
        const idempotencyKey = `accrual:${periodKey}:${empId}:${ltId}`;
        const existingTx = await LeaveBalanceTransaction.exists({ idempotencyKey });
        if (existingTx) {
          skippedCount += 1;
          if (dryRun) {
            previewItems.push({
              employeeId: empId,
              employeeName: `${emp.firstName} ${emp.lastName}`,
              leaveTypeName: lt.name,
              amount: 0,
              unit: lt.unit,
              status: 'already_credited',
            });
          }
          continue;
        }

        if (dryRun) {
          creditedCount += 1;
          previewItems.push({
            employeeId: empId,
            employeeName: `${emp.firstName} ${emp.lastName}`,
            leaveTypeName: lt.name,
            amount: creditAmount,
            unit: lt.unit,
            status: 'credited',
          });
          continue;
        }

        await withTransaction(async (session) => {
          let bal = await EmployeeLeaveBalance.findOne(
            { employeeId: emp._id, leaveTypeId: lt._id, year },
            null,
            { session }
          );
          if (!bal) {
            const [createdBal] = await EmployeeLeaveBalance.create(
              [
                {
                  employeeId: emp._id,
                  leaveTypeId: lt._id,
                  year,
                  openingDays: 0,
                  allocatedDays: 0,
                  monthlyCreditedDays: 0,
                  usedDays: 0,
                  pendingDays: 0,
                  carryForwardDays: 0,
                  unit: lt.unit,
                  version: 0,
                },
              ],
              { session }
            );
            bal = createdBal;
          }

          let actualCredit = creditAmount;
          if (lt.maxAccumulation > 0) {
            const currentAvailable = round2(
              (bal.openingDays ?? 0) +
                bal.allocatedDays +
                bal.carryForwardDays -
                bal.usedDays
            );
            const headroom = Math.max(0, round2(lt.maxAccumulation - currentAvailable));
            actualCredit = Math.min(creditAmount, headroom);
          }
          if (actualCredit <= 0) {
            skippedCount += 1;
            return;
          }

          const updatedBal = await EmployeeLeaveBalance.findOneAndUpdate(
            { _id: bal._id, version: bal.version },
            {
              $inc: {
                allocatedDays: actualCredit,
                monthlyCreditedDays: txType === 'monthly_credit' ? actualCredit : 0,
                version: 1,
              },
            },
            { session, returnDocument: 'after' }
          );
          if (!updatedBal) return;

          await LeaveBalanceTransaction.create(
            [
              {
                employeeId: emp._id,
                leaveTypeId: lt._id,
                balanceId: updatedBal._id,
                year,
                type: txType,
                unit: lt.unit,
                amount: actualCredit,
                balanceAfter: {
                  allocated: updatedBal.allocatedDays,
                  carryForward: updatedBal.carryForwardDays,
                  used: updatedBal.usedDays,
                  pending: updatedBal.pendingDays,
                },
                actorUserId: actorUserId ? new Types.ObjectId(actorUserId) : undefined,
                reason: reason || `Scheduled ${lt.accrualMethod} accrual for ${periodKey}`,
                idempotencyKey,
              },
            ],
            { session }
          );
          creditedCount += 1;
        });
      }
    }

    if (!dryRun && actorUserId) {
      await ConfigurationAuditLog.create({
        configType: 'monthly_accrual',
        action: 'monthly_accrual.executed',
        newValues: { year, month, leaveTypeId: leaveTypeId ?? 'all', creditedCount, skippedCount },
        changedByUserId: new Types.ObjectId(actorUserId),
        effectiveDate: new Date(Date.UTC(year, month - 1, 1)),
        reason,
      });
    }

    return {
      year,
      month,
      dryRun,
      creditedCount,
      skippedCount,
      previewItems: previewItems.slice(0, 100),
    };
  }

  async listTransactions(filters: {
    employeeId?: string;
    leaveTypeId?: string;
    year?: number;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(1, filters.page ?? 1);
    const limit = Math.min(100, Math.max(1, filters.limit ?? 25));
    const query: Record<string, unknown> = {};
    if (filters.employeeId) query.employeeId = new Types.ObjectId(filters.employeeId);
    if (filters.leaveTypeId) query.leaveTypeId = new Types.ObjectId(filters.leaveTypeId);
    if (filters.year) query.year = filters.year;

    const [items, totalItems] = await Promise.all([
      LeaveBalanceTransaction.find(query)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate([
          { path: 'employeeId', select: 'firstName lastName employeeCode' },
          { path: 'leaveTypeId', select: 'name code unit' },
          { path: 'actorUserId', select: 'firstName lastName' },
        ])
        .lean(),
      LeaveBalanceTransaction.countDocuments(query),
    ]);

    const totalPages = Math.max(1, Math.ceil(totalItems / limit));
    return {
      items,
      meta: {
        page,
        limit,
        totalItems,
        totalPages,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1,
      },
    };
  }
}

export const leaveAccrualService = new LeaveAccrualService();
