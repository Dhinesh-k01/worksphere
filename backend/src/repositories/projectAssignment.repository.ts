import { IProjectAssignment, ProjectAssignment } from '../models/ProjectAssignment.model.js';
import { BaseRepository } from './base.repository.js';

export class ProjectAssignmentRepository extends BaseRepository<IProjectAssignment> {
  constructor() {
    super(ProjectAssignment);
  }
}

export const projectAssignmentRepository = new ProjectAssignmentRepository();
