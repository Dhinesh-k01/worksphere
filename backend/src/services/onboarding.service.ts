import { Types } from 'mongoose';
import {
  Attendance,
  Client,
  Department,
  Employee,
  EmployeeLeaveBalance,
  Holiday,
  LeaveRequest,
  LeaveType,
  OnboardingJourney,
  OnboardingProgress,
  Project,
  ProjectAssignment,
  ProjectDocument,
  Role,
  Task,
  Ticket,
  TimeEntry,
  Timesheet,
  User,
} from '../models/index.js';
import { AuthenticatedUser } from '../types/auth.types.js';
import { UpdateOnboardingInput } from '../validators/onboarding.validator.js';

export const CURRENT_ONBOARDING_VERSION = 1;

export interface OnboardingChecklistItem {
  id: string;
  title: string;
  description: string;
  whyItMatters: string;
  route: string;
  optional: boolean;
  completed: boolean;
}

export const resolveOnboardingJourney = (user: AuthenticatedUser): OnboardingJourney => {
  const roles = new Set(user.roles ?? []);
  const perms = new Set(user.permissions ?? []);

  if (
    roles.has('client') ||
    (perms.has('client_portal.view') && !perms.has('employee.read') && !perms.has('project.read'))
  ) {
    return 'client';
  }
  if (
    roles.has('super_admin') ||
    roles.has('director') ||
    roles.has('managing_director') ||
    perms.has('roles.manage') ||
    perms.has('dashboard.management.view')
  ) {
    return 'super_admin_director';
  }
  if (
    roles.has('hr_manager') ||
    roles.has('hr') ||
    perms.has('employee.create') ||
    perms.has('hr.config.manage') ||
    perms.has('dashboard.hr.view')
  ) {
    return 'hr';
  }
  if (
    roles.has('project_manager') ||
    perms.has('project.create') ||
    perms.has('project.assignment.manage') ||
    perms.has('dashboard.project_manager.view')
  ) {
    return 'project_manager';
  }
  if (
    roles.has('team_leader') ||
    perms.has('task.assign') ||
    perms.has('eod.read.team') ||
    perms.has('dashboard.team_leader.view')
  ) {
    return 'team_leader';
  }
  return 'employee';
};

export class OnboardingService {
  private hasPerm(user: AuthenticatedUser, perm?: string): boolean {
    if (!perm) return true;
    return user.permissions.includes(perm);
  }

  private async computeLiveChecklist(
    user: AuthenticatedUser,
    journey: OnboardingJourney
  ): Promise<OnboardingChecklistItem[]> {
    const perms = new Set(user.permissions ?? []);
    const empObjId =
      user.employeeId && Types.ObjectId.isValid(user.employeeId)
        ? new Types.ObjectId(user.employeeId)
        : null;
    const clientObjId =
      user.clientId && Types.ObjectId.isValid(user.clientId)
        ? new Types.ObjectId(user.clientId)
        : null;

    if (journey === 'client') {
      const [hasProjects, hasTickets, hasDocs] = await Promise.all([
        clientObjId ? Project.exists({ clientId: clientObjId }) : Promise.resolve(null),
        clientObjId ? Ticket.exists({ clientId: clientObjId }) : Promise.resolve(null),
        ProjectDocument.exists({ clientVisible: true }),
      ]);
      const items: OnboardingChecklistItem[] = [
        {
          id: 'client_portal_projects',
          title: 'Review Your Organization Projects',
          description: 'View active project progress, milestones, and target delivery dates.',
          whyItMatters: 'Keeps your stakeholders aligned on scope and milestone progress.',
          route: '/client-portal',
          optional: false,
          completed: Boolean(hasProjects),
        },
        {
          id: 'client_portal_tickets',
          title: 'Track or Raise Support Tickets',
          description: 'Submit support requests and follow client-visible responses.',
          whyItMatters: 'Ensures issues are logged against SLA timelines.',
          route: '/client-portal',
          optional: true,
          completed: Boolean(hasTickets),
        },
        {
          id: 'client_portal_documents',
          title: 'Access Shared Project Documents',
          description: 'Download specifications and reports shared with your organization.',
          whyItMatters: 'Centralizes approved deliverables in one secure portal.',
          route: '/client-portal',
          optional: true,
          completed: Boolean(hasDocs),
        },
      ];
      return items;
    }

    if (journey === 'super_admin_director' || journey === 'hr') {
      const [
        hasDept,
        roleCount,
        hasEmp,
        hasActiveTeamUser,
        hasClient,
        hasProject,
        hasAssignment,
        hasTask,
        hasLeaveType,
        hasHoliday,
      ] = await Promise.all([
        Department.exists({ isActive: true }),
        Role.countDocuments({ isActive: true }),
        Employee.exists({ employmentStatus: 'active' }),
        User.exists({ status: 'active', email: { $ne: user.email } }),
        Client.exists({ isActive: true }),
        Project.exists({ status: { $ne: 'cancelled' } }),
        ProjectAssignment.exists({ status: 'active' }),
        Task.exists({}),
        LeaveType.exists({ isActive: true }),
        Holiday.exists({ status: 'active' }),
      ]);

      const raw: Array<OnboardingChecklistItem & { perm?: string }> = [
        {
          id: 'dept_setup',
          title: 'Create Active Departments',
          description: 'Define departments such as Engineering, QA, Product, and HR.',
          whyItMatters: 'Employees and department attendance reports depend on active departments.',
          route: '/departments',
          optional: false,
          completed: Boolean(hasDept),
          perm: 'department.read',
        },
        {
          id: 'roles_setup',
          title: 'Configure Roles & Permissions',
          description: 'Review role permissions and sidebar dashboard access for each team role.',
          whyItMatters: 'Controls which dashboards and modules invited users can access.',
          route: '/roles',
          optional: false,
          completed: roleCount >= 2,
          perm: 'roles.manage',
        },
        {
          id: 'employee_setup',
          title: 'Add Employee Records',
          description: 'Register team members with their department, designation, and manager.',
          whyItMatters: 'Projects, tasks, attendance, and leave balances require valid employee records.',
          route: '/employees',
          optional: false,
          completed: Boolean(hasEmp),
          perm: 'employee.read',
        },
        {
          id: 'invite_activation',
          title: 'Invite & Activate Team Members',
          description: 'Send invitations so team members can activate their accounts.',
          whyItMatters: 'Invited users cannot sign in until they accept their invite.',
          route: '/employees',
          optional: true,
          completed: Boolean(hasActiveTeamUser),
          perm: 'employee.create',
        },
        {
          id: 'client_setup',
          title: 'Set Up Client Master',
          description: 'Add client organizations and optionally invite Client Portal contacts.',
          whyItMatters: 'Client-facing projects and tickets link directly to Client Master records.',
          route: '/clients',
          optional: true,
          completed: Boolean(hasClient),
          perm: 'client.read',
        },
        {
          id: 'project_setup',
          title: 'Create First Project',
          description: 'Set up a project with manager, timeline, and estimated effort.',
          whyItMatters: 'Tasks, time tracking, and milestones are organized under projects.',
          route: '/projects',
          optional: false,
          completed: Boolean(hasProject),
          perm: 'project.read',
        },
        {
          id: 'project_assignment_setup',
          title: 'Assign Team Members to Projects',
          description: 'Allocate employees and percentages in Project Assignments.',
          whyItMatters: 'Enables capacity tracking and resource utilization analytics.',
          route: '/project-assignments',
          optional: false,
          completed: Boolean(hasAssignment),
          perm: 'project.assignment.read',
        },
        {
          id: 'task_setup',
          title: 'Create & Assign Project Tasks',
          description: 'Break projects into actionable tasks with due dates and assignees.',
          whyItMatters: 'Project completion percentage is calculated automatically from task completion.',
          route: '/tasks',
          optional: false,
          completed: Boolean(hasTask),
          perm: 'task.read',
        },
        {
          id: 'leave_policy_setup',
          title: 'Configure Leave Policies & HR Settings',
          description: 'Verify leave types, working days, and attendance policy rules.',
          whyItMatters: 'Attendance percentage and leave balance deductions rely on configured rules.',
          route: '/hr-config',
          optional: false,
          completed: Boolean(hasLeaveType),
          perm: 'hr.config.read',
        },
        {
          id: 'holiday_setup',
          title: 'Set Up Company Holiday Calendar',
          description: 'Add public and company holidays for the active year.',
          whyItMatters: 'Prevents holidays from being counted as absences or leave days.',
          route: '/holidays',
          optional: true,
          completed: Boolean(hasHoliday),
        },
      ];

      return raw
        .filter((item) => !item.perm || perms.has(item.perm))
        .map(({ perm: _p, ...rest }) => rest);
    }

    if (journey === 'project_manager' || journey === 'team_leader') {
      const [hasProject, hasAssignment, hasTask, hasTimeEntry, hasTimesheet] = await Promise.all([
        empObjId
          ? Project.exists({ $or: [{ managerId: empObjId }, { teamLeaderId: empObjId }, { memberIds: empObjId }] })
          : Project.exists({}),
        ProjectAssignment.exists({ status: 'active' }),
        Task.exists({}),
        empObjId ? TimeEntry.exists({ employeeId: empObjId }) : Promise.resolve(null),
        empObjId ? Timesheet.exists({ employeeId: empObjId }) : Promise.resolve(null),
      ]);

      const raw: Array<OnboardingChecklistItem & { perm?: string }> = [
        {
          id: 'pm_projects',
          title: 'Review Assigned Projects',
          description: 'Check project timelines, milestones, and central completion progress.',
          whyItMatters: 'Gives you visibility into delayed projects and upcoming deadlines.',
          route: '/projects',
          optional: false,
          completed: Boolean(hasProject),
          perm: 'project.read',
        },
        {
          id: 'pm_assignments',
          title: 'Check Team Resource Allocations',
          description: 'Ensure team members are assigned with balanced capacity.',
          whyItMatters: 'Prevents over-allocation across concurrent projects.',
          route: '/project-assignments',
          optional: true,
          completed: Boolean(hasAssignment),
          perm: 'project.assignment.read',
        },
        {
          id: 'pm_tasks',
          title: 'Manage & Assign Tasks',
          description: 'Create, prioritize, and track tasks across workflow stages.',
          whyItMatters: 'Keeps delivery metrics and EOD summaries accurate.',
          route: '/tasks',
          optional: false,
          completed: Boolean(hasTask),
          perm: 'task.read',
        },
        {
          id: 'pm_time_tracking',
          title: 'Log or Review Time Entries',
          description: 'Track billable and non-billable work against project tasks.',
          whyItMatters: 'Feeds project effort variance and utilization charts.',
          route: '/time-tracking',
          optional: true,
          completed: Boolean(hasTimeEntry),
          perm: 'time_entry.read',
        },
        {
          id: 'pm_timesheets',
          title: 'Submit or Approve Weekly Timesheets',
          description: 'Review team timesheets and approve billable hours.',
          whyItMatters: 'Locks verified hours for reporting.',
          route: '/timesheets',
          optional: true,
          completed: Boolean(hasTimesheet),
          perm: 'timesheet.read',
        },
      ];
      return raw
        .filter((item) => !item.perm || perms.has(item.perm))
        .map(({ perm: _p, ...rest }) => rest);
    }

    // Employee journey
    const [hasAttendance, hasLeaveBal, hasLeaveReq, hasTask, hasTimeEntry, hasTimesheet] =
      await Promise.all([
        empObjId ? Attendance.exists({ employeeId: empObjId }) : Promise.resolve(null),
        empObjId ? EmployeeLeaveBalance.exists({ employeeId: empObjId }) : Promise.resolve(null),
        empObjId ? LeaveRequest.exists({ employeeId: empObjId }) : Promise.resolve(null),
        empObjId ? Task.exists({ assigneeId: empObjId }) : Promise.resolve(null),
        empObjId ? TimeEntry.exists({ employeeId: empObjId }) : Promise.resolve(null),
        empObjId ? Timesheet.exists({ employeeId: empObjId }) : Promise.resolve(null),
      ]);

    const raw: Array<OnboardingChecklistItem & { perm?: string }> = [
      {
        id: 'emp_profile',
        title: 'Review Your Profile & Photo',
        description: 'Verify your name, profile photo, and notification preferences.',
        whyItMatters: 'Helps teammates identify you in chat, meetings, and tasks.',
        route: '/profile',
        optional: false,
        completed: Boolean(user.profilePhotoUrl && user.firstName),
      },
      {
        id: 'emp_checkin',
        title: 'Record Your First Check-In',
        description: 'Use Attendance & Leave to check in at the start of your workday.',
        whyItMatters: 'Tracks daily attendance and enables checkout EOD reporting.',
        route: '/attendance',
        optional: false,
        completed: Boolean(hasAttendance),
        perm: 'attendance.read',
      },
      {
        id: 'emp_tasks',
        title: 'View Your Assigned Tasks',
        description: 'Check task priorities, due dates, and update your progress.',
        whyItMatters: 'Keeps your team leader and project progress up to date.',
        route: '/tasks',
        optional: false,
        completed: Boolean(hasTask),
        perm: 'task.read',
      },
      {
        id: 'emp_time',
        title: 'Log Work Hours in Time Tracking',
        description: 'Start a timer or log manual hours against your tasks.',
        whyItMatters: 'Automatically populates your weekly timesheet.',
        route: '/time-tracking',
        optional: true,
        completed: Boolean(hasTimeEntry),
        perm: 'time_entry.read',
      },
      {
        id: 'emp_timesheet',
        title: 'Submit Your Weekly Timesheet',
        description: 'Bundle your logged time entries and submit for manager review.',
        whyItMatters: 'Ensures your work hours are approved on time.',
        route: '/timesheets',
        optional: true,
        completed: Boolean(hasTimesheet),
        perm: 'timesheet.read',
      },
      {
        id: 'emp_leave',
        title: 'Check Leave Balance & Holidays',
        description: 'Review your allocated leave days and upcoming company holidays.',
        whyItMatters: 'Helps you plan time off smoothly.',
        route: '/attendance',
        optional: true,
        completed: Boolean(hasLeaveBal || hasLeaveReq),
        perm: 'leave.read',
      },
    ];

    return raw
      .filter((item) => !item.perm || this.hasPerm(user, item.perm))
      .map(({ perm: _p, ...rest }) => rest);
  }

  private summarizeChecklist(checklist: OnboardingChecklistItem[]) {
    const mandatory = checklist.filter((i) => !i.optional);
    const basis = mandatory.length > 0 ? mandatory : checklist;
    const completedCount = basis.filter((i) => i.completed).length;
    const completionPercentage =
      basis.length > 0 ? Math.round((completedCount / basis.length) * 100) : 100;
    const recommendedNextStep =
      mandatory.find((i) => !i.completed) ?? checklist.find((i) => !i.completed) ?? null;

    return { completionPercentage, recommendedNextStep };
  }

  async getOnboardingState(user: AuthenticatedUser) {
    const journey = resolveOnboardingJourney(user);
    const uid = new Types.ObjectId(user.userId);

    const checklist = await this.computeLiveChecklist(user, journey);
    const checklistProgress: Record<string, boolean> = {};
    for (const item of checklist) {
      checklistProgress[item.id] = item.completed;
    }

    const doc = await OnboardingProgress.findOneAndUpdate(
      { userId: uid },
      {
        $set: {
          journey,
          checklistProgress,
          lastVisitedAt: new Date(),
        },
        $setOnInsert: {
          userId: uid,
          onboardingVersion: CURRENT_ONBOARDING_VERSION,
          welcomeScreenCompleted: false,
          tourStarted: false,
          tourCompleted: false,
          tourDismissed: false,
          completedSteps: [],
          currentStep: 0,
        },
      },
      { upsert: true, new: true }
    ).lean();

    const { completionPercentage, recommendedNextStep } = this.summarizeChecklist(checklist);

    return {
      progress: {
        onboardingVersion: doc.onboardingVersion,
        journey: doc.journey,
        welcomeScreenCompleted: doc.welcomeScreenCompleted,
        tourStarted: doc.tourStarted,
        tourCompleted: doc.tourCompleted,
        tourDismissed: doc.tourDismissed,
        completedSteps: doc.completedSteps,
        currentStep: doc.currentStep,
        lastVisitedAt: doc.lastVisitedAt,
      },
      checklist,
      completionPercentage,
      recommendedNextStep,
    };
  }

  async updateOnboardingState(user: AuthenticatedUser, input: UpdateOnboardingInput) {
    const journey = resolveOnboardingJourney(user);
    const uid = new Types.ObjectId(user.userId);

    const setFields: Record<string, unknown> = {
      journey,
      lastVisitedAt: new Date(),
    };
    if (input.welcomeScreenCompleted !== undefined) {
      setFields.welcomeScreenCompleted = input.welcomeScreenCompleted;
    }
    if (input.tourStarted !== undefined) setFields.tourStarted = input.tourStarted;
    if (input.tourCompleted !== undefined) setFields.tourCompleted = input.tourCompleted;
    if (input.tourDismissed !== undefined) setFields.tourDismissed = input.tourDismissed;
    if (input.currentStep !== undefined) setFields.currentStep = input.currentStep;
    if (input.onboardingVersion !== undefined) {
      setFields.onboardingVersion = input.onboardingVersion;
    }

    const updateOps: Record<string, unknown> = {
      $set: setFields,
      $setOnInsert: {
        userId: uid,
        onboardingVersion: CURRENT_ONBOARDING_VERSION,
      },
    };
    if (input.completedStepId) {
      updateOps.$addToSet = { completedSteps: input.completedStepId };
    }

    await OnboardingProgress.findOneAndUpdate({ userId: uid }, updateOps, {
      upsert: true,
      new: true,
    });

    return this.getOnboardingState(user);
  }

  async replayTour(user: AuthenticatedUser) {
    const journey = resolveOnboardingJourney(user);
    const uid = new Types.ObjectId(user.userId);

    await OnboardingProgress.findOneAndUpdate(
      { userId: uid },
      {
        $set: {
          journey,
          welcomeScreenCompleted: true,
          tourStarted: true,
          tourCompleted: false,
          tourDismissed: false,
          currentStep: 0,
          lastVisitedAt: new Date(),
        },
        $setOnInsert: {
          userId: uid,
          onboardingVersion: CURRENT_ONBOARDING_VERSION,
          completedSteps: [],
        },
      },
      { upsert: true, new: true }
    );

    return this.getOnboardingState(user);
  }
}

export const onboardingService = new OnboardingService();
