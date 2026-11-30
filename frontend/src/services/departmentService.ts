import { apiClient } from './api';
import { ApiEnvelope } from './healthService';
import { PaginationMeta } from './roleService';

export interface DepartmentManager {
  _id: string;
  firstName: string;
  lastName: string;
  employeeCode: string;
  email: string;
  designation: string;
}

export interface DepartmentItem {
  _id: string;
  name: string;
  code: string;
  description?: string;
  managerId?: DepartmentManager | null;
  isActive: boolean;
  createdAt: string;
}

export interface DepartmentDetail extends DepartmentItem {
  employees: Array<{
    _id: string;
    employeeCode: string;
    firstName: string;
    lastName: string;
    email: string;
    designation: string;
    employmentStatus: string;
  }>;
}

export const departmentService = {
  async list(params: {
    page?: number;
    limit?: number;
    search?: string;
    isActive?: 'true' | 'false';
  }): Promise<{ items: DepartmentItem[]; meta: PaginationMeta }> {
    const res = await apiClient.get<
      ApiEnvelope<DepartmentItem[]> & { meta: PaginationMeta }
    >('/departments', { params });
    return { items: res.data.data, meta: res.data.meta };
  },

  async getById(id: string): Promise<DepartmentDetail> {
    const res = await apiClient.get<ApiEnvelope<DepartmentDetail>>(`/departments/${id}`);
    return res.data.data;
  },

  async create(payload: {
    name: string;
    code: string;
    description?: string;
    managerId?: string | null;
  }): Promise<DepartmentItem> {
    const res = await apiClient.post<ApiEnvelope<DepartmentItem>>('/departments', payload);
    return res.data.data;
  },

  async update(
    id: string,
    payload: {
      name?: string;
      code?: string;
      description?: string;
      managerId?: string | null;
      isActive?: boolean;
    }
  ): Promise<DepartmentItem> {
    const res = await apiClient.patch<ApiEnvelope<DepartmentItem>>(
      `/departments/${id}`,
      payload
    );
    return res.data.data;
  },
};
