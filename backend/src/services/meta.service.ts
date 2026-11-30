import { leaveTypeRepository } from '../repositories/leaveType.repository.js';
import { permissionRepository } from '../repositories/permission.repository.js';
import { roleRepository } from '../repositories/role.repository.js';
import { PaginationOptions } from '../types/pagination.types.js';
import { cacheService } from './cache.service.js';

export class MetaService {
  getSystemEnums() {
    return {
      employmentStatus: ['active', 'inactive', 'on_leave', 'terminated'],
      projectPriority: ['low', 'medium', 'high', 'critical'],
      projectStatus: ['planning', 'active', 'on_hold', 'completed', 'cancelled'],
      taskPriority: ['low', 'medium', 'high', 'urgent'],
      taskStatus: ['todo', 'in_progress', 'in_review', 'completed'],
      leaveUnit: ['days', 'hours'],
      attendanceStatus: ['present', 'late', 'half_day', 'absent'],
      leaveRequestStatus: ['pending', 'approved', 'rejected', 'cancelled'],
    };
  }

  async getActiveLeaveTypes() {
    const { value } = await cacheService.getOrSet(
      'ws:meta:leave-types:v2',
      300,
      () =>
        leaveTypeRepository.findMany(
          { isActive: true },
          {
            projection: {
              name: 1,
              code: 1,
              description: 1,
              defaultDaysPerYear: 1,
              isPaid: 1,
              carryForwardLimit: 1,
              unit: 1,
            },
            sort: { name: 1 },
          }
        )
    );
    return value;
  }

  async getActiveRoles() {
    const { value } = await cacheService.getOrSet('ws:meta:roles', 300, () =>
      roleRepository.findMany(
        { isActive: true },
        {
          projection: {
            name: 1,
            slug: 1,
            description: 1,
            menuKeys: 1,
            isSystem: 1,
          },
          sort: { name: 1 },
        }
      )
    );
    return value;
  }

  async getPermissions(pagination: PaginationOptions, moduleFilter?: string) {
    const filter: Record<string, unknown> = { isActive: true };
    if (moduleFilter) {
      filter.module = moduleFilter.toLowerCase();
    }
    if (pagination.search) {
      filter.$or = [
        { key: { $regex: pagination.search, $options: 'i' } },
        { description: { $regex: pagination.search, $options: 'i' } },
      ];
    }

    return permissionRepository.findPaginated(filter, pagination, {
      projection: { key: 1, module: 1, description: 1 },
    });
  }
}

export const metaService = new MetaService();
