import { IPermission, Permission } from '../models/index.js';
import { BaseRepository } from './base.repository.js';

export class PermissionRepository extends BaseRepository<IPermission> {
  constructor() {
    super(Permission);
  }
}

export const permissionRepository = new PermissionRepository();
