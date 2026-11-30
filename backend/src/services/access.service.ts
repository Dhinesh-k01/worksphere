import { Types } from 'mongoose';
import { PERMISSIONS } from '../config/permissions.js';
import { Employee, Project, Task, User } from '../models/index.js';
import { AuthenticatedUser } from '../types/auth.types.js';

/**
 * Central authorization helpers for project / task scoped data.
 * Every service that exposes project, task, chat or EOD data must go through
 * these checks: frontend menu visibility is never relied on.
 */

type IdLike = Types.ObjectId | string | { _id?: unknown } | null | undefined;

export const toIdString = (value: IdLike): string | undefined => {
  if (!value) return undefined;
  if (typeof value === 'string') return value;
  if (value instanceof Types.ObjectId) return value.toHexString();
  if (typeof value === 'object' && '_id' in value && value._id) {
    return String(value._id);
  }
  return String(value);
};

export interface ProjectLike {
  _id: unknown;
  managerId?: IdLike;
  teamLeaderId?: IdLike;
  memberIds?: IdLike[];
}

export interface TaskLike {
  _id: unknown;
  projectId: IdLike;
  assigneeId?: IdLike;
  reporterId?: IdLike;
  createdBy?: IdLike;
  assignedBy?: IdLike;
  taskManagerId?: IdLike;
  collaboratorIds?: IdLike[];
}

export interface ProjectRelation {
  isManager: boolean;
  isTeamLeader: boolean;
  isMember: boolean;
  isParticipant: boolean;
}

export class AccessService {
  hasPermission(user: AuthenticatedUser, key: string): boolean {
    return user.permissions.includes(key);
  }

  canViewAllProjects(user: AuthenticatedUser): boolean {
    return this.hasPermission(user, PERMISSIONS.PROJECT_VIEW_ALL);
  }

  /** Resolves the Employee linked to the authenticated user (by link, then by email). */
  async resolveEmployeeId(user: AuthenticatedUser): Promise<string | undefined> {
    if (user.employeeId) return user.employeeId;
    const emp = await Employee.findOne({ email: user.email }, { _id: 1 }).lean();
    return emp ? String(emp._id) : undefined;
  }

  getProjectRelation(project: ProjectLike, employeeId?: string): ProjectRelation {
    if (!employeeId) {
      return { isManager: false, isTeamLeader: false, isMember: false, isParticipant: false };
    }
    const isManager = toIdString(project.managerId) === employeeId;
    const isTeamLeader = toIdString(project.teamLeaderId) === employeeId;
    const isMember = (project.memberIds ?? []).some((m) => toIdString(m) === employeeId);
    return { isManager, isTeamLeader, isMember, isParticipant: isManager || isTeamLeader || isMember };
  }

  /** Mongo filter for projects the user participates in (manager, team leader or member). */
  participantProjectFilter(employeeId: string): Record<string, unknown> {
    const empObjectId = new Types.ObjectId(employeeId);
    return {
      $or: [
        { managerId: empObjectId },
        { teamLeaderId: empObjectId },
        { memberIds: empObjectId },
      ],
    };
  }

  /** 'all' when the user may see every project, otherwise the list of accessible project ids. */
  async getAccessibleProjectIds(user: AuthenticatedUser): Promise<'all' | string[]> {
    if (this.canViewAllProjects(user)) return 'all';
    const employeeId = await this.resolveEmployeeId(user);
    if (!employeeId) return [];
    const projects = await Project.find(this.participantProjectFilter(employeeId), { _id: 1 }).lean();
    return projects.map((p) => String(p._id));
  }

  async canAccessProject(user: AuthenticatedUser, project: ProjectLike | null): Promise<boolean> {
    if (!project) return false;
    if (this.canViewAllProjects(user)) return true;
    const employeeId = await this.resolveEmployeeId(user);
    return this.getProjectRelation(project, employeeId).isParticipant;
  }

  /** Mongo filter restricting a task query to tasks the user can access. */
  async buildTaskScopeFilter(user: AuthenticatedUser): Promise<Record<string, unknown> | null> {
    if (this.canViewAllProjects(user)) return null;
    const employeeId = await this.resolveEmployeeId(user);
    if (!employeeId) return { _id: { $in: [] } };
    const projectIds = await this.getAccessibleProjectIds(user);
    const empObjectId = new Types.ObjectId(employeeId);
    return {
      $or: [
        { projectId: { $in: (projectIds as string[]).map((id) => new Types.ObjectId(id)) } },
        { assigneeId: empObjectId },
        { reporterId: empObjectId },
        { assignedBy: empObjectId },
        { taskManagerId: empObjectId },
        { collaboratorIds: empObjectId },
      ],
    };
  }

  async canAccessTask(user: AuthenticatedUser, task: TaskLike | null): Promise<boolean> {
    if (!task) return false;
    if (this.canViewAllProjects(user)) return true;
    const employeeId = await this.resolveEmployeeId(user);
    if (!employeeId) return false;
    if (
      toIdString(task.assigneeId) === employeeId ||
      toIdString(task.reporterId) === employeeId ||
      toIdString(task.assignedBy) === employeeId ||
      toIdString(task.taskManagerId) === employeeId ||
      (task.collaboratorIds ?? []).some((c) => toIdString(c) === employeeId)
    ) {
      return true;
    }
    const project = await Project.findById(toIdString(task.projectId), {
      managerId: 1,
      teamLeaderId: 1,
      memberIds: 1,
    }).lean();
    return project ? this.getProjectRelation(project, employeeId).isParticipant : false;
  }

  /**
   * Task discussion participants: assignee, reporter (assigner), project manager
   * and team leader. Users with project.view_all may also participate.
   */
  async canAccessTaskDiscussion(user: AuthenticatedUser, task: TaskLike | null): Promise<boolean> {
    if (!task) return false;
    if (this.canViewAllProjects(user)) return true;
    const employeeId = await this.resolveEmployeeId(user);
    if (!employeeId) return false;
    const participants = await this.getTaskParticipantEmployeeIds(task);
    return participants.includes(employeeId);
  }

  async getTaskParticipantEmployeeIds(task: TaskLike): Promise<string[]> {
    const project = await Project.findById(toIdString(task.projectId), {
      managerId: 1,
      teamLeaderId: 1,
    }).lean();
    const ids = [
      toIdString(task.assigneeId),
      toIdString(task.reporterId),
      toIdString(task.assignedBy),
      toIdString(task.taskManagerId),
      ...(task.collaboratorIds ?? []).map((c) => toIdString(c)),
      toIdString(project?.managerId),
      toIdString(project?.teamLeaderId),
    ].filter((v): v is string => Boolean(v));
    return Array.from(new Set(ids));
  }

  /**
   * Task ownership & edit permission check (Module 2):
   * Only the task creator, task assigner/reporter, task manager, project manager,
   * project team leader, or an admin with project.view_all may edit task details,
   * reassign the task, or manage task collaborators.
   */
  async canEditTaskDetails(
    user: AuthenticatedUser,
    task: TaskLike | null
  ): Promise<{ allowed: boolean; reason?: string }> {
    if (!task) return { allowed: false, reason: 'Task not found' };
    if (this.canViewAllProjects(user)) return { allowed: true };

    if (task.createdBy && toIdString(task.createdBy) === user.userId) {
      return { allowed: true };
    }

    const employeeId = await this.resolveEmployeeId(user);
    if (!employeeId) {
      return {
        allowed: false,
        reason: 'You do not have permission to edit this task. Please contact the task assigner or project manager.',
      };
    }

    if (
      toIdString(task.reporterId) === employeeId ||
      toIdString(task.assignedBy) === employeeId ||
      toIdString(task.taskManagerId) === employeeId
    ) {
      return { allowed: true };
    }

    const project = await Project.findById(toIdString(task.projectId), {
      managerId: 1,
      teamLeaderId: 1,
    }).lean();
    if (
      project &&
      (toIdString(project.managerId) === employeeId || toIdString(project.teamLeaderId) === employeeId)
    ) {
      return { allowed: true };
    }

    return {
      allowed: false,
      reason: 'You do not have permission to edit this task. Please contact the task assigner or project manager.',
    };
  }

  async canManageProjectMembers(
    user: AuthenticatedUser,
    project: ProjectLike | null
  ): Promise<boolean> {
    if (!project) return false;
    if (this.canViewAllProjects(user)) return true;
    const employeeId = await this.resolveEmployeeId(user);
    const relation = this.getProjectRelation(project, employeeId);
    return relation.isManager || relation.isTeamLeader;
  }

  getProjectParticipantEmployeeIds(project: ProjectLike): string[] {
    const ids = [
      toIdString(project.managerId),
      toIdString(project.teamLeaderId),
      ...(project.memberIds ?? []).map((m) => toIdString(m)),
    ].filter((v): v is string => Boolean(v));
    return Array.from(new Set(ids));
  }

  /** Maps Employee ids to active User ids using both link directions. */
  async employeeIdsToUserIds(employeeIds: string[]): Promise<Map<string, string>> {
    const result = new Map<string, string>();
    const unique = Array.from(new Set(employeeIds.filter(Boolean)));
    if (unique.length === 0) return result;
    const objectIds = unique.map((id) => new Types.ObjectId(id));

    const [employees, users] = await Promise.all([
      Employee.find({ _id: { $in: objectIds } }, { userId: 1, email: 1 }).lean(),
      User.find({ employeeId: { $in: objectIds }, isActive: true }, { employeeId: 1 }).lean(),
    ]);

    for (const u of users) {
      if (u.employeeId) result.set(String(u.employeeId), String(u._id));
    }
    const missingEmails: Array<{ empId: string; email: string }> = [];
    for (const e of employees) {
      const empId = String(e._id);
      if (result.has(empId)) continue;
      if (e.userId) result.set(empId, String(e.userId));
      else if (e.email) missingEmails.push({ empId, email: e.email });
    }
    if (missingEmails.length > 0) {
      const byEmail = await User.find(
        { email: { $in: missingEmails.map((m) => m.email) }, isActive: true },
        { email: 1 }
      ).lean();
      const userByEmail = new Map(byEmail.map((u) => [u.email, String(u._id)]));
      for (const m of missingEmails) {
        const uid = userByEmail.get(m.email);
        if (uid) result.set(m.empId, uid);
      }
    }
    return result;
  }

  async loadTask(taskId: string) {
    return Task.findById(taskId).lean();
  }
}

export const accessService = new AccessService();
