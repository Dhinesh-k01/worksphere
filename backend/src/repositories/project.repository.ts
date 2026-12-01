import { IProject, Project } from '../models/index.js';
import { PaginatedResult, PaginationOptions } from '../types/pagination.types.js';
import { BaseRepository } from './base.repository.js';

export class ProjectRepository extends BaseRepository<IProject> {
  constructor() {
    super(Project);
  }

  async findPaginatedWithRelations(
    filter: Record<string, unknown>,
    pagination: PaginationOptions
  ): Promise<PaginatedResult<Record<string, unknown>>> {
    return this.findPaginated(filter, pagination, {
      populate: [
        { path: 'clientId', select: 'clientId companyName status' },
        { path: 'managerId', select: 'firstName lastName employeeCode email' },
        { path: 'teamLeaderId', select: 'firstName lastName employeeCode email' },
        { path: 'departmentId', select: 'name code' },
        { path: 'memberIds', select: 'firstName lastName employeeCode' },
      ],
    });
  }

  async findByIdWithRelations(id: string) {
    return this.findById(id, {
      populate: [
        { path: 'clientId', select: 'clientId companyName status primaryContactPerson contactEmail' },
        { path: 'managerId', select: 'firstName lastName employeeCode email designation' },
        { path: 'teamLeaderId', select: 'firstName lastName employeeCode email designation' },
        { path: 'departmentId', select: 'name code' },
        { path: 'memberIds', select: 'firstName lastName employeeCode designation' },
      ],
    });
  }
}

export const projectRepository = new ProjectRepository();
