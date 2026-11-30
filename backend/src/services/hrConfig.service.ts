import { Types } from 'mongoose';
import {
  ConfigurationAuditLog,
  Holiday,
  HolidayType,
  LeaveAccrualMethod,
  LeaveType,
  LeaveUnit,
} from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { settingsService } from './settings.service.js';

export class HrConfigService {
  async getOverview() {
    const [leaveTypes, leaveYear, workingDays, attendance] = await Promise.all([
      LeaveType.find().sort({ name: 1 }).lean(),
      settingsService.getLeaveYearSettings(),
      settingsService.getWorkingDaysSchedule(),
      settingsService.getPublicAttendanceSettings(),
    ]);
    const totalHolidays = await Holiday.countDocuments({
      year: leaveYear.currentYear,
      status: 'active',
    });
    return {
      leaveTypes,
      activeLeavePoliciesCount: leaveTypes.filter((l) => l.isActive).length,
      totalLeaveTypesCount: leaveTypes.length,
      leaveYear,
      totalHolidays,
      workingDays,
      attendance,
    };
  }

  async listLeavePolicies() {
    return LeaveType.find().sort({ isActive: -1, name: 1 }).lean();
  }

  async createLeavePolicy(
    input: {
      name: string;
      code: string;
      description?: string;
      defaultDaysPerYear: number;
      monthlyAllocation?: number;
      accrualMethod?: LeaveAccrualMethod;
      maxAccumulation?: number;
      carryForwardEnabled?: boolean;
      carryForwardLimit?: number;
      minDuration?: number;
      maxConsecutiveDays?: number;
      halfDayAllowed?: boolean;
      isPaid?: boolean;
      unit?: LeaveUnit;
      allowNegativeBalance?: boolean;
      applicableCategories?: string[];
      effectiveStartDate?: Date;
      effectiveEndDate?: Date;
      isActive?: boolean;
    },
    actorUserId: string,
    reason?: string
  ) {
    const code = input.code.trim().toUpperCase();
    const dup = await LeaveType.exists({ $or: [{ code }, { name: input.name.trim() }] });
    if (dup) {
      throw new ApiError(409, 'A leave type with this name or code already exists');
    }

    const created = await LeaveType.create({
      ...input,
      name: input.name.trim(),
      code,
      monthlyAllocation:
        input.monthlyAllocation ??
        (input.accrualMethod === 'monthly'
          ? Math.round((input.defaultDaysPerYear / 12) * 100) / 100
          : 0),
    });

    await ConfigurationAuditLog.create({
      configType: 'leave_policy',
      entityId: created._id,
      action: 'leave_policy.created',
      newValues: created.toObject() as unknown as Record<string, unknown>,
      changedByUserId: new Types.ObjectId(actorUserId),
      effectiveDate: input.effectiveStartDate ?? new Date(),
      reason,
    });

    return created.toObject();
  }

  async updateLeavePolicy(
    id: string,
    patch: Record<string, unknown>,
    actorUserId: string,
    reason?: string
  ) {
    const existing = await LeaveType.findById(id).lean();
    if (!existing) throw new ApiError(404, 'Leave policy not found');

    const { reason: _r, ...updateFields } = patch;
    if (typeof updateFields.code === 'string') {
      updateFields.code = updateFields.code.trim().toUpperCase();
    }

    const updated = await LeaveType.findByIdAndUpdate(
      id,
      { $set: updateFields },
      { returnDocument: 'after', runValidators: true }
    ).lean();

    await ConfigurationAuditLog.create({
      configType: 'leave_policy',
      entityId: existing._id,
      action: 'leave_policy.updated',
      previousValues: existing as unknown as Record<string, unknown>,
      newValues: updated as unknown as Record<string, unknown>,
      changedByUserId: new Types.ObjectId(actorUserId),
      effectiveDate: (updateFields.effectiveStartDate as Date | undefined) ?? new Date(),
      reason,
    });

    return updated;
  }

  previewLeaveAllocation(input: {
    name: string;
    defaultDaysPerYear: number;
    monthlyAllocation?: number;
    accrualMethod: LeaveAccrualMethod;
    unit: LeaveUnit;
    maxAccumulation?: number;
  }) {
    const unitLabel = input.unit === 'hours' ? 'hours' : 'days';
    const months = [
      'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
      'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
    ];
    const monthlyAmt =
      input.monthlyAllocation && input.monthlyAllocation > 0
        ? input.monthlyAllocation
        : Math.round((input.defaultDaysPerYear / 12) * 100) / 100;

    let running = 0;
    const schedule = months.map((m, idx) => {
      let credited = 0;
      if (input.accrualMethod === 'annual' && idx === 0) {
        credited = input.defaultDaysPerYear;
      } else if (input.accrualMethod === 'monthly') {
        credited = monthlyAmt;
      } else if (input.accrualMethod === 'quarterly' && idx % 3 === 0) {
        credited = Math.round((input.defaultDaysPerYear / 4) * 100) / 100;
      }
      running = Math.round((running + credited) * 100) / 100;
      if (input.maxAccumulation && input.maxAccumulation > 0) {
        running = Math.min(running, input.maxAccumulation);
      }
      return { month: m, credited, cumulativeBalance: running };
    });

    return {
      leaveName: input.name,
      unit: unitLabel,
      accrualMethod: input.accrualMethod,
      annualEntitlement: input.defaultDaysPerYear,
      monthlyAllocation: input.accrualMethod === 'monthly' ? monthlyAmt : 0,
      schedule,
    };
  }

  async listHolidays(filters: { year?: number; month?: number; type?: HolidayType; search?: string }) {
    const query: Record<string, unknown> = {};
    if (filters.year) query.year = filters.year;
    if (filters.type) query.type = filters.type;
    if (filters.month && filters.year) {
      const prefix = `${filters.year}-${String(filters.month).padStart(2, '0')}`;
      query.dateKey = { $regex: `^${prefix}` };
    }
    if (filters.search?.trim()) {
      query.name = { $regex: filters.search.trim(), $options: 'i' };
    }
    return Holiday.find(query)
      .populate({ path: 'applicableDepartments', select: 'name code' })
      .sort({ dateKey: 1 })
      .lean();
  }

  async createHoliday(
    input: {
      name: string;
      dateKey: string;
      type: HolidayType;
      description?: string;
      applicableDepartments?: string[];
      isPaid?: boolean;
      isOptional?: boolean;
      status?: 'active' | 'inactive';
    },
    actorUserId: string
  ) {
    const year = Number(input.dateKey.slice(0, 4));
    const date = new Date(`${input.dateKey}T00:00:00.000Z`);
    const dup = await Holiday.exists({ dateKey: input.dateKey, name: input.name.trim() });
    if (dup) throw new ApiError(409, 'This holiday already exists on the selected date');

    const created = await Holiday.create({
      name: input.name.trim(),
      date,
      dateKey: input.dateKey,
      year,
      type: input.type,
      description: input.description ?? '',
      applicableDepartments: (input.applicableDepartments ?? []).map((id) => new Types.ObjectId(id)),
      isPaid: input.isPaid ?? true,
      isOptional: input.isOptional ?? input.type === 'optional',
      status: input.status ?? 'active',
      createdBy: new Types.ObjectId(actorUserId),
    });

    await ConfigurationAuditLog.create({
      configType: 'holiday_calendar',
      entityId: created._id,
      action: 'holiday.created',
      newValues: created.toObject() as unknown as Record<string, unknown>,
      changedByUserId: new Types.ObjectId(actorUserId),
      effectiveDate: date,
    });

    return created.toObject();
  }

  async updateHoliday(id: string, patch: Record<string, unknown>, actorUserId: string) {
    const existing = await Holiday.findById(id).lean();
    if (!existing) throw new ApiError(404, 'Holiday not found');

    const update: Record<string, unknown> = { ...patch };
    if (typeof patch.dateKey === 'string') {
      update.year = Number(patch.dateKey.slice(0, 4));
      update.date = new Date(`${patch.dateKey}T00:00:00.000Z`);
    }

    const updated = await Holiday.findByIdAndUpdate(
      id,
      { $set: update },
      { returnDocument: 'after', runValidators: true }
    ).lean();

    await ConfigurationAuditLog.create({
      configType: 'holiday_calendar',
      entityId: existing._id,
      action: 'holiday.updated',
      previousValues: existing as unknown as Record<string, unknown>,
      newValues: updated as unknown as Record<string, unknown>,
      changedByUserId: new Types.ObjectId(actorUserId),
      effectiveDate: (update.date as Date | undefined) ?? existing.date,
    });

    return updated;
  }

  async deleteHoliday(id: string, actorUserId: string) {
    const existing = await Holiday.findById(id).lean();
    if (!existing) throw new ApiError(404, 'Holiday not found');
    await Holiday.deleteOne({ _id: id });
    await ConfigurationAuditLog.create({
      configType: 'holiday_calendar',
      entityId: existing._id,
      action: 'holiday.deleted',
      previousValues: existing as unknown as Record<string, unknown>,
      changedByUserId: new Types.ObjectId(actorUserId),
      effectiveDate: existing.date,
    });
    return { deleted: true };
  }

  async importHolidays(
    items: Array<{ name: string; dateKey: string; type?: HolidayType; description?: string; isPaid?: boolean; isOptional?: boolean }>,
    actorUserId: string
  ) {
    let createdCount = 0;
    let skippedCount = 0;
    for (const item of items) {
      const exists = await Holiday.exists({ dateKey: item.dateKey, name: item.name.trim() });
      if (exists) {
        skippedCount += 1;
        continue;
      }
      await this.createHoliday(
        {
          name: item.name,
          dateKey: item.dateKey,
          type: item.type ?? 'company',
          description: item.description,
          isPaid: item.isPaid ?? true,
          isOptional: item.isOptional ?? item.type === 'optional',
        },
        actorUserId
      );
      createdCount += 1;
    }
    return { createdCount, skippedCount };
  }

  async listConfigHistory(filters: { configType?: string; page?: number; limit?: number }) {
    const page = Math.max(1, filters.page ?? 1);
    const limit = Math.min(100, Math.max(1, filters.limit ?? 25));
    const query: Record<string, unknown> = {};
    if (filters.configType) query.configType = filters.configType;
    const [items, totalItems] = await Promise.all([
      ConfigurationAuditLog.find(query)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate({ path: 'changedByUserId', select: 'firstName lastName email' })
        .lean(),
      ConfigurationAuditLog.countDocuments(query),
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

export const hrConfigService = new HrConfigService();
