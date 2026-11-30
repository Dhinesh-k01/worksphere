import { auditLogRepository } from '../repositories/auditLog.repository.js';
import { departmentRepository } from '../repositories/department.repository.js';
import { employeeRepository } from '../repositories/employee.repository.js';
import { PaginationOptions } from '../types/pagination.types.js';
import { ApiError } from '../utils/ApiError.js';
import { RequestMeta } from './auth.service.js';
import { cacheService } from './cache.service.js';

export class DepartmentService {
  private async validateManager(managerId?: string | null) {
    if (!managerId) return;
    const manager = await employeeRepository.findById(managerId);
    if (!manager) {
      throw new ApiError(400, 'Referenced department manager does not exist');
    }
  }

  async listDepartments(
    pagination: PaginationOptions,
    isActiveFilter?: boolean
  ) {
    const filter: Record<string, unknown> = {};
    if (isActiveFilter !== undefined) {
      filter.isActive = isActiveFilter;
    }
    if (pagination.search) {
      filter.$or = [
        { name: { $regex: pagination.search, $options: 'i' } },
        { code: { $regex: pagination.search, $options: 'i' } },
      ];
    }
    return departmentRepository.findPaginatedWithManager(filter, pagination);
  }

  async getDepartmentById(id: string) {
    const dept = await departmentRepository.findByIdWithManager(id);
    if (!dept) {
      throw new ApiError(404, 'Department not found');
    }
    const employees = await employeeRepository.findMany(
      { departmentId: id as unknown as never },
      {
        projection: {
          employeeCode: 1,
          firstName: 1,
          lastName: 1,
          email: 1,
          designation: 1,
          employmentStatus: 1,
        },
        sort: { firstName: 1 },
      }
    );
    return { ...dept, employees };
  }

  async createDepartment(
    input: {
      name: string;
      code: string;
      description?: string;
      managerId?: string | null;
    },
    actorUserId: string,
    meta: RequestMeta
  ) {
    const duplicate = await departmentRepository.exists({
      $or: [{ name: input.name }, { code: input.code }],
    });
    if (duplicate) {
      throw new ApiError(409, 'A department with this name or code already exists');
    }

    await this.validateManager(input.managerId);

    const created = await departmentRepository.create({
      name: input.name,
      code: input.code,
      description: input.description ?? '',
      managerId: input.managerId ? (input.managerId as unknown as never) : undefined,
      isActive: true,
    });

    await auditLogRepository.create({
      actorUserId: actorUserId as unknown as never,
      action: 'department.create',
      entityType: 'Department',
      entityId: created._id as never,
      metadata: { name: input.name, code: input.code },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    await cacheService.invalidatePattern('ws:dashboard:*');
    return departmentRepository.findByIdWithManager(String(created._id));
  }

  async updateDepartment(
    id: string,
    input: {
      name?: string;
      code?: string;
      description?: string;
      managerId?: string | null;
      isActive?: boolean;
    },
    actorUserId: string,
    meta: RequestMeta
  ) {
    const existing = await departmentRepository.findById(id);
    if (!existing) {
      throw new ApiError(404, 'Department not found');
    }

    if (input.managerId !== undefined) {
      await this.validateManager(input.managerId);
    }

    const updatePayload: Record<string, unknown> = {};
    if (input.name !== undefined) updatePayload.name = input.name;
    if (input.code !== undefined) updatePayload.code = input.code;
    if (input.description !== undefined) updatePayload.description = input.description;
    if (input.isActive !== undefined) updatePayload.isActive = input.isActive;
    if (input.managerId !== undefined) {
      updatePayload.managerId = input.managerId || null;
    }

    await departmentRepository.updateById(id, { $set: updatePayload });

    await auditLogRepository.create({
      actorUserId: actorUserId as unknown as never,
      action: 'department.update',
      entityType: 'Department',
      entityId: id as unknown as never,
      metadata: updatePayload,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    await cacheService.invalidatePattern('ws:dashboard:*');
    return departmentRepository.findByIdWithManager(id);
  }
}

export const departmentService = new DepartmentService();
