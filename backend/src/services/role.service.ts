import { isKnownMenuKey } from '../config/menuRegistry.js';
import { auditLogRepository } from '../repositories/auditLog.repository.js';
import { permissionRepository } from '../repositories/permission.repository.js';
import { roleRepository } from '../repositories/role.repository.js';
import { userRepository } from '../repositories/user.repository.js';
import { RequestMeta } from './auth.service.js';
import { cacheService } from './cache.service.js';
import { PaginationOptions } from '../types/pagination.types.js';
import { ApiError } from '../utils/ApiError.js';

export class RoleService {
  private async validatePermissionIds(permissionIds: string[]) {
    if (permissionIds.length === 0) return;
    const uniqueIds = Array.from(new Set(permissionIds));
    const count = await permissionRepository.count({
      _id: { $in: uniqueIds as unknown as never[] },
      isActive: true,
    });
    if (count !== uniqueIds.length) {
      throw new ApiError(400, 'One or more permission IDs are invalid or inactive');
    }
  }

  private validateMenuKeys(menuKeys: string[]) {
    const unknown = menuKeys.filter((key) => !isKnownMenuKey(key));
    if (unknown.length > 0) {
      throw new ApiError(400, `Unknown menu key(s): ${unknown.join(', ')}`);
    }
  }

  async listRoles() {
    return roleRepository.findAllWithPermissions();
  }

  async getRoleById(id: string) {
    const role = await roleRepository.findByIdWithPermissions(id);
    if (!role) {
      throw new ApiError(404, 'Role not found');
    }
    return role;
  }

  private deriveSlug(name: string): string {
    return name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 60);
  }

  async createRole(
    input: {
      name: string;
      slug?: string;
      description?: string;
      permissionIds: string[];
      menuKeys: string[];
    },
    actorUserId: string,
    meta: RequestMeta
  ) {
    const slug = (input.slug?.trim() || this.deriveSlug(input.name)).toLowerCase();
    if (!/^[a-z0-9_]{2,60}$/.test(slug)) {
      throw new ApiError(400, 'Role slug must be 2–60 lowercase letters, numbers, or underscores');
    }

    const existing = await roleRepository.exists({
      $or: [{ slug }, { name: input.name }],
    });
    if (existing) {
      throw new ApiError(409, 'A role with this name or slug already exists');
    }

    await this.validatePermissionIds(input.permissionIds);
    this.validateMenuKeys(input.menuKeys);

    const created = await roleRepository.create({
      name: input.name,
      slug,
      description: input.description ?? '',
      permissions: Array.from(new Set(input.permissionIds)) as unknown as never[],
      menuKeys: Array.from(new Set(input.menuKeys)),
      isSystem: false,
      isActive: true,
    });

    await auditLogRepository.create({
      actorUserId: actorUserId as unknown as never,
      action: 'role.create',
      entityType: 'Role',
      entityId: created._id as never,
      metadata: { name: input.name, slug },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    await cacheService.invalidateKey('ws:meta:roles');
    return roleRepository.findByIdWithPermissions(String(created._id));
  }

  async updateRole(
    id: string,
    input: {
      name?: string;
      description?: string;
      permissionIds?: string[];
      menuKeys?: string[];
      isActive?: boolean;
    },
    actorUserId: string,
    meta: RequestMeta
  ) {
    const existing = await roleRepository.findById(id);
    if (!existing) {
      throw new ApiError(404, 'Role not found');
    }

    if (existing.slug === 'super_admin' && input.isActive === false) {
      throw new ApiError(400, 'Super Admin role cannot be deactivated');
    }

    if (input.permissionIds) {
      await this.validatePermissionIds(input.permissionIds);
    }

    const updatePayload: Record<string, unknown> = {};
    if (input.name !== undefined) updatePayload.name = input.name;
    if (input.description !== undefined) updatePayload.description = input.description;
    if (input.permissionIds !== undefined) {
      updatePayload.permissions = Array.from(new Set(input.permissionIds));
    }
    if (input.menuKeys !== undefined) {
      this.validateMenuKeys(input.menuKeys);
      updatePayload.menuKeys = Array.from(new Set(input.menuKeys));
    }
    if (input.isActive !== undefined) updatePayload.isActive = input.isActive;

    await roleRepository.updateById(id, { $set: updatePayload });

    await auditLogRepository.create({
      actorUserId: actorUserId as unknown as never,
      action: 'role.update',
      entityType: 'Role',
      entityId: id as unknown as never,
      metadata: updatePayload,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    await cacheService.invalidateKey('ws:meta:roles');
    return roleRepository.findByIdWithPermissions(id);
  }

  async assignPermissions(
    id: string,
    permissionIds: string[],
    menuKeys: string[] | undefined,
    actorUserId: string,
    meta: RequestMeta
  ) {
    const existing = await roleRepository.findById(id);
    if (!existing) {
      throw new ApiError(404, 'Role not found');
    }

    await this.validatePermissionIds(permissionIds);

    const updateFields: Record<string, unknown> = {
      permissions: Array.from(new Set(permissionIds)),
    };
    if (menuKeys !== undefined) {
      this.validateMenuKeys(menuKeys);
      updateFields.menuKeys = Array.from(new Set(menuKeys));
    }

    await roleRepository.updateById(id, { $set: updateFields });

    await auditLogRepository.create({
      actorUserId: actorUserId as unknown as never,
      action: 'role.permissions_update',
      entityType: 'Role',
      entityId: id as unknown as never,
      metadata: { permissionCount: permissionIds.length, menuKeys },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    await cacheService.invalidateKey('ws:meta:roles');
    return roleRepository.findByIdWithPermissions(id);
  }

  async listUsers(
    pagination: PaginationOptions,
    filters: { roleId?: string; isActive?: boolean } = {}
  ) {
    const filter: Record<string, unknown> = {};
    if (filters.roleId) filter.roles = filters.roleId;
    if (filters.isActive !== undefined) filter.isActive = filters.isActive;
    if (pagination.search) {
      filter.$or = [
        { firstName: { $regex: pagination.search, $options: 'i' } },
        { lastName: { $regex: pagination.search, $options: 'i' } },
        { email: { $regex: pagination.search, $options: 'i' } },
      ];
    }
    return userRepository.findPaginatedWithRoles(filter, pagination);
  }

  async assignRolesToUser(
    targetUserId: string,
    roleIds: string[],
    actorUserId: string,
    meta: RequestMeta
  ) {
    const user = await userRepository.findById(targetUserId);
    if (!user) {
      throw new ApiError(404, 'User not found');
    }

    const uniqueRoleIds = Array.from(new Set(roleIds));
    const validRolesCount = await roleRepository.count({
      _id: { $in: uniqueRoleIds as unknown as never[] },
      isActive: true,
    });
    if (validRolesCount !== uniqueRoleIds.length) {
      throw new ApiError(400, 'One or more role IDs are invalid or inactive');
    }

    await userRepository.updateById(targetUserId, {
      $set: { roles: uniqueRoleIds },
    });

    await auditLogRepository.create({
      actorUserId: actorUserId as unknown as never,
      action: 'user.roles_update',
      entityType: 'User',
      entityId: targetUserId as unknown as never,
      metadata: { roleIds: uniqueRoleIds },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return userRepository.findById(targetUserId, {
      projection: { passwordHash: 0, passwordResetTokenHash: 0, passwordResetExpiresAt: 0 },
      populate: { path: 'roles', select: 'name slug' },
    });
  }
}

export const roleService = new RoleService();
