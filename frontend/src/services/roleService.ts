import { apiClient } from './api';
import { ApiEnvelope } from './healthService';

export interface PermissionItem {
  _id: string;
  key: string;
  module: string;
  description: string;
}

export interface RoleItem {
  _id: string;
  name: string;
  slug: string;
  description: string;
  permissions: PermissionItem[];
  menuKeys: string[];
  isSystem: boolean;
  isActive: boolean;
}

export interface UserListItem {
  _id: string;
  firstName: string;
  lastName: string;
  email: string;
  roles: Array<{ _id: string; name: string; slug: string }>;
  isActive: boolean;
  createdAt: string;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  totalItems: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

export const roleService = {
  async listRoles(): Promise<RoleItem[]> {
    const res = await apiClient.get<ApiEnvelope<RoleItem[]>>('/roles');
    return res.data.data;
  },

  async createRole(payload: {
    name: string;
    slug: string;
    description?: string;
    permissionIds: string[];
    menuKeys: string[];
  }): Promise<RoleItem> {
    const res = await apiClient.post<ApiEnvelope<RoleItem>>('/roles', payload);
    return res.data.data;
  },

  async updateRole(
    id: string,
    payload: {
      name?: string;
      description?: string;
      permissionIds?: string[];
      menuKeys?: string[];
      isActive?: boolean;
    }
  ): Promise<RoleItem> {
    const res = await apiClient.patch<ApiEnvelope<RoleItem>>(`/roles/${id}`, payload);
    return res.data.data;
  },

  async listAllPermissions(): Promise<PermissionItem[]> {
    const res = await apiClient.get<ApiEnvelope<PermissionItem[]>>(
      '/meta/permissions?page=1&limit=100'
    );
    return res.data.data;
  },

  async listUsers(params: {
    page?: number;
    limit?: number;
    search?: string;
    roleId?: string;
    isActive?: 'true' | 'false';
  }): Promise<{ items: UserListItem[]; meta: PaginationMeta }> {
    const res = await apiClient.get<
      ApiEnvelope<UserListItem[]> & { meta: PaginationMeta }
    >('/users', { params });
    return { items: res.data.data, meta: res.data.meta };
  },

  async assignUserRoles(userId: string, roleIds: string[]): Promise<UserListItem> {
    const res = await apiClient.put<ApiEnvelope<UserListItem>>(
      `/users/${userId}/roles`,
      { roleIds }
    );
    return res.data.data;
  },
};
