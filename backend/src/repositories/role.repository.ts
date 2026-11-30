import { IRole, Role } from '../models/index.js';
import { BaseRepository } from './base.repository.js';

export class RoleRepository extends BaseRepository<IRole> {
  constructor() {
    super(Role);
  }

  async findAllWithPermissions() {
    return this.model
      .find({})
      .populate('permissions', 'key module description')
      .sort({ name: 1 })
      .lean()
      .exec();
  }

  async findByIdWithPermissions(id: string) {
    return this.model
      .findById(id)
      .populate('permissions', 'key module description')
      .lean()
      .exec();
  }
}

export const roleRepository = new RoleRepository();
