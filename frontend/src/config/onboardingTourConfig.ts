import { OnboardingJourney } from '../services/onboardingService';

export type TourPlacement = 'right' | 'left' | 'top' | 'bottom' | 'center';

export interface OnboardingTourStep {
  id: string;
  journey: OnboardingJourney;
  order: number;
  title: string;
  description: string;
  whyItMatters: string;
  route: string;
  targetSelector: string;
  sidebarGroupId?: string;
  placement?: TourPlacement;
  permission?: string;
  anyPermissions?: string[];
  menuKey?: string;
  optional?: boolean;
}

export interface PageHelpGuide {
  title: string;
  summary: string;
  tips: string[];
  recommendedOrder?: string;
}

export const JOURNEY_LABELS: Record<OnboardingJourney, string> = {
  super_admin_director: 'Super Admin / Managing Director',
  hr: 'HR & People Operations',
  project_manager: 'Project Manager',
  team_leader: 'Team Leader',
  employee: 'Employee Workspace',
  client: 'Client Portal',
};

const ALL_TOUR_STEPS: OnboardingTourStep[] = [
  // =========================================================================
  // 1. SUPER ADMIN / MANAGING DIRECTOR
  // =========================================================================
  {
    id: 'sa_dashboard',
    journey: 'super_admin_director',
    order: 1,
    title: 'Welcome to WorkSphere Management Dashboard',
    description:
      'Monitor organization-wide headcount, active projects, attendance trends, and pending approvals from one central command view.',
    whyItMatters:
      'Gives leadership real-time visibility once your departments, employees, and projects are configured.',
    route: '/dashboard/management',
    targetSelector: '[data-tour="menu-dashboard_management"]',
    sidebarGroupId: 'overview',
    placement: 'right',
    permission: 'dashboard.management.view',
    menuKey: 'dashboard_management',
  },
  {
    id: 'sa_departments',
    journey: 'super_admin_director',
    order: 2,
    title: 'Step 1: Create Departments',
    description:
      'Set up your core departments (Engineering, Design, HR, Operations) under Organization Management.',
    whyItMatters:
      'Departments must exist before assigning employees to teams and reporting hierarchies.',
    route: '/departments',
    targetSelector: '[data-tour="menu-departments"]',
    sidebarGroupId: 'organization',
    placement: 'right',
    permission: 'department.read',
    menuKey: 'departments',
  },
  {
    id: 'sa_roles',
    journey: 'super_admin_director',
    order: 3,
    title: 'Step 2: Configure Roles & Permissions',
    description:
      'Review and tailor role permissions and menu access keys before onboarding staff.',
    whyItMatters:
      'Roles control which modules, dashboards, and sensitive actions each employee can access.',
    route: '/roles',
    targetSelector: '[data-tour="menu-roles"]',
    sidebarGroupId: 'admin_security',
    placement: 'right',
    permission: 'roles.manage',
    menuKey: 'roles',
  },
  {
    id: 'sa_employees',
    journey: 'super_admin_director',
    order: 4,
    title: 'Step 3: Add & Invite Employees',
    description:
      'Create employee profiles, link them to departments and roles, and send account activation invitations.',
    whyItMatters:
      'Employees must exist and be activated before they can be assigned to projects, tasks, or attendance tracking.',
    route: '/employees',
    targetSelector: '[data-tour="menu-employees"]',
    sidebarGroupId: 'organization',
    placement: 'right',
    permission: 'employee.read',
    menuKey: 'employees',
  },
  {
    id: 'sa_clients',
    journey: 'super_admin_director',
    order: 5,
    title: 'Step 4: Set Up Client Master (Optional)',
    description:
      'Register client organizations and primary contacts if your organization delivers client-facing projects.',
    whyItMatters:
      'Clients must exist before creating client-linked projects and enabling Client Portal visibility.',
    route: '/clients',
    targetSelector: '[data-tour="menu-clients"]',
    sidebarGroupId: 'organization',
    placement: 'right',
    permission: 'client.read',
    menuKey: 'clients',
    optional: true,
  },
  {
    id: 'sa_projects',
    journey: 'super_admin_director',
    order: 6,
    title: 'Step 5: Create Projects',
    description:
      'Create internal or client-linked projects with timelines, managers, and status tracking.',
    whyItMatters:
      'Projects provide the workspace container required for team assignments, tasks, timesheets, and documents.',
    route: '/projects',
    targetSelector: '[data-tour="menu-projects"]',
    sidebarGroupId: 'project_task',
    placement: 'right',
    permission: 'project.read',
    menuKey: 'projects',
  },
  {
    id: 'sa_assignments',
    journey: 'super_admin_director',
    order: 7,
    title: 'Step 6: Assign Project Team Members',
    description:
      'Allocate employees and team leaders to active projects with their project roles.',
    whyItMatters:
      'Assigned members gain visibility into project tasks, chat channels, time tracking, and repositories.',
    route: '/project-assignments',
    targetSelector: '[data-tour="menu-project_assignments"]',
    sidebarGroupId: 'project_task',
    placement: 'right',
    permission: 'project.assignment.read',
    menuKey: 'project_assignments',
  },
  {
    id: 'sa_tasks',
    journey: 'super_admin_director',
    order: 8,
    title: 'Step 7: Create & Assign Tasks',
    description:
      'Break projects into actionable tasks with priorities, due dates, and assignees.',
    whyItMatters:
      'Tasks drive day-to-day execution, progress tracking, and EOD/timesheet reporting.',
    route: '/tasks',
    targetSelector: '[data-tour="menu-tasks"]',
    sidebarGroupId: 'project_task',
    placement: 'right',
    permission: 'task.read',
    menuKey: 'tasks',
  },
  {
    id: 'sa_hr_config',
    journey: 'super_admin_director',
    order: 9,
    title: 'Step 8: Configure HR, Attendance & Leave Policies',
    description:
      'Define working days, shift timings, weekly offs, and leave types for your organization.',
    whyItMatters:
      'Attendance check-in/out and employee leave requests depend on these baseline HR rules.',
    route: '/hr-config',
    targetSelector: '[data-tour="menu-hr_config"]',
    sidebarGroupId: 'hr_attendance',
    placement: 'right',
    anyPermissions: [
      'hr.config.read',
      'hr.config.manage',
      'leave.policy.manage',
      'attendance.policy.manage',
    ],
    menuKey: 'hr_config',
  },
  {
    id: 'sa_holidays',
    journey: 'super_admin_director',
    order: 10,
    title: 'Step 9: Set Up Holiday Calendar',
    description:
      'Publish company holidays so attendance and leave calculations automatically exclude non-working days.',
    whyItMatters:
      'Prevents false absence flags and inaccurate leave deductions on official holidays.',
    route: '/holidays',
    targetSelector: '[data-tour="menu-holidays"]',
    sidebarGroupId: 'hr_attendance',
    placement: 'right',
    anyPermissions: ['attendance.read', 'holiday.manage', 'hr.config.read'],
    menuKey: 'holidays',
  },
  {
    id: 'sa_analytics',
    journey: 'super_admin_director',
    order: 11,
    title: 'Step 10: Review Analytics & Reports',
    description:
      'Explore executive analytics, productivity metrics, and audit logs as your teams begin operating.',
    whyItMatters:
      'Helps leadership spot bottlenecks, utilization trends, and compliance status early.',
    route: '/analytics',
    targetSelector: '[data-tour="menu-analytics"]',
    sidebarGroupId: 'reports_analytics',
    placement: 'right',
    permission: 'reports.read',
    menuKey: 'analytics',
  },
  {
    id: 'sa_help',
    journey: 'super_admin_director',
    order: 12,
    title: 'Help & Getting Started Anytime',
    description:
      'Click the Help button in the top bar anytime to open your setup checklist, replay this tour, or view page guidance.',
    whyItMatters:
      'Keeps your team unblocked without cluttering the main navigation.',
    route: '/dashboard/management',
    targetSelector: '[data-tour="help-button"]',
    placement: 'bottom',
  },

  // =========================================================================
  // 2. HR / ADMINISTRATOR
  // =========================================================================
  {
    id: 'hr_dashboard',
    journey: 'hr',
    order: 1,
    title: 'Welcome to Your HR Dashboard',
    description:
      'Track workforce headcount, today’s attendance status, pending leave approvals, and upcoming celebrations.',
    whyItMatters:
      'Your daily starting point for people operations and compliance.',
    route: '/dashboard/hr',
    targetSelector: '[data-tour="menu-dashboard_hr"]',
    sidebarGroupId: 'overview',
    placement: 'right',
    permission: 'dashboard.hr.view',
    menuKey: 'dashboard_hr',
  },
  {
    id: 'hr_employees',
    journey: 'hr',
    order: 2,
    title: 'Employee Management & Invitations',
    description:
      'Create employee records, complete profile details, and send activation invites to new hires.',
    whyItMatters:
      'Active employee profiles are required before leave balances and attendance tracking apply.',
    route: '/employees',
    targetSelector: '[data-tour="menu-employees"]',
    sidebarGroupId: 'organization',
    placement: 'right',
    permission: 'employee.read',
    menuKey: 'employees',
  },
  {
    id: 'hr_config',
    journey: 'hr',
    order: 3,
    title: 'Attendance & Leave Policy Configuration',
    description:
      'Configure working days, weekly offs, leave policies, and monthly leave allocations.',
    whyItMatters:
      'Ensures accurate attendance statuses and automated leave balance calculations.',
    route: '/hr-config',
    targetSelector: '[data-tour="menu-hr_config"]',
    sidebarGroupId: 'hr_attendance',
    placement: 'right',
    anyPermissions: [
      'hr.config.read',
      'hr.config.manage',
      'leave.policy.manage',
      'attendance.policy.manage',
    ],
    menuKey: 'hr_config',
  },
  {
    id: 'hr_holidays',
    journey: 'hr',
    order: 4,
    title: 'Holiday Calendar',
    description:
      'Manage company-wide holidays and observance dates for the year.',
    whyItMatters:
      'Employees see upcoming holidays and leave requests automatically skip holiday dates.',
    route: '/holidays',
    targetSelector: '[data-tour="menu-holidays"]',
    sidebarGroupId: 'hr_attendance',
    placement: 'right',
    anyPermissions: ['attendance.read', 'holiday.manage', 'hr.config.read'],
    menuKey: 'holidays',
  },
  {
    id: 'hr_attendance_master',
    journey: 'hr',
    order: 5,
    title: 'Attendance Master & Leave Approvals',
    description:
      'Review organization-wide attendance logs, late marks, and approve or reject leave requests.',
    whyItMatters:
      'Keeps payroll-ready attendance records accurate and gives employees timely responses.',
    route: '/attendance-master',
    targetSelector: '[data-tour="menu-attendance_master"]',
    sidebarGroupId: 'hr_attendance',
    placement: 'right',
    permission: 'attendance.master.read',
    menuKey: 'attendance_master',
  },
  {
    id: 'hr_celebrations',
    journey: 'hr',
    order: 6,
    title: 'Work Anniversaries & Birthdays',
    description:
      'Stay ahead of employee milestones, work anniversaries, and birthdays.',
    whyItMatters:
      'Helps build team culture and recognition across departments.',
    route: '/celebrations',
    targetSelector: '[data-tour="menu-celebrations"]',
    sidebarGroupId: 'hr_attendance',
    placement: 'right',
    permission: 'hr.celebrations.read',
    menuKey: 'celebrations',
  },
  {
    id: 'hr_help',
    journey: 'hr',
    order: 7,
    title: 'Help & Getting Started Checklist',
    description:
      'Use the Help button anytime to check HR setup progress or replay this guided walkthrough.',
    whyItMatters:
      'Quickly verifies which HR configurations are live and which need attention.',
    route: '/dashboard/hr',
    targetSelector: '[data-tour="help-button"]',
    placement: 'bottom',
  },

  // =========================================================================
  // 3. PROJECT MANAGER
  // =========================================================================
  {
    id: 'pm_dashboard',
    journey: 'project_manager',
    order: 1,
    title: 'Welcome to Project Manager Dashboard',
    description:
      'View project health, milestone progress, task bottlenecks, and team workload at a glance.',
    whyItMatters:
      'Centralizes delivery metrics so you can keep every project on schedule.',
    route: '/dashboard/project-manager',
    targetSelector: '[data-tour="menu-dashboard_project_manager"]',
    sidebarGroupId: 'overview',
    placement: 'right',
    permission: 'dashboard.project_manager.view',
    menuKey: 'dashboard_project_manager',
  },
  {
    id: 'pm_projects',
    journey: 'project_manager',
    order: 2,
    title: 'Project Master',
    description:
      'Create, edit, and monitor projects, client associations, budgets, and timelines.',
    whyItMatters:
      'Projects must exist before team members, tasks, and documents can be organized under them.',
    route: '/projects',
    targetSelector: '[data-tour="menu-projects"]',
    sidebarGroupId: 'project_task',
    placement: 'right',
    permission: 'project.read',
    menuKey: 'projects',
  },
  {
    id: 'pm_assignments',
    journey: 'project_manager',
    order: 3,
    title: 'Project Assignments & Team Members',
    description:
      'Assign team leaders and contributors to your projects with appropriate responsibilities.',
    whyItMatters:
      'Only assigned members can collaborate in project chat, log time, and pick up project tasks.',
    route: '/project-assignments',
    targetSelector: '[data-tour="menu-project_assignments"]',
    sidebarGroupId: 'project_task',
    placement: 'right',
    permission: 'project.assignment.read',
    menuKey: 'project_assignments',
  },
  {
    id: 'pm_tasks',
    journey: 'project_manager',
    order: 4,
    title: 'Task Creation, Assignment & Progress',
    description:
      'Create tasks, assign owners, update priorities, and track completion status.',
    whyItMatters:
      'Clear task ownership keeps sprints predictable and measurable.',
    route: '/tasks',
    targetSelector: '[data-tour="menu-tasks"]',
    sidebarGroupId: 'project_task',
    placement: 'right',
    permission: 'task.read',
    menuKey: 'tasks',
  },
  {
    id: 'pm_time_timesheets',
    journey: 'project_manager',
    order: 5,
    title: 'Time Tracking & Timesheets',
    description:
      'Monitor logged hours across tasks and review submitted team timesheets.',
    whyItMatters:
      'Tracks billable/non-billable effort and prevents project overruns.',
    route: '/timesheets',
    targetSelector: '[data-tour="menu-timesheets"]',
    sidebarGroupId: 'project_task',
    placement: 'right',
    permission: 'timesheet.read',
    menuKey: 'timesheets',
  },
  {
    id: 'pm_chat_meetings',
    journey: 'project_manager',
    order: 6,
    title: 'Project Chat & Meetings',
    description:
      'Collaborate in project channels and schedule syncs or client reviews via Meetings.',
    whyItMatters:
      'Keeps project decisions and meeting notes tied directly to your workspace.',
    route: '/chat',
    targetSelector: '[data-tour="menu-chat"]',
    sidebarGroupId: 'communication',
    placement: 'right',
    anyPermissions: ['chat.project', 'chat.task'],
    menuKey: 'chat',
  },
  {
    id: 'pm_tickets_repo',
    journey: 'project_manager',
    order: 7,
    title: 'Tickets & Project Repository',
    description:
      'Handle client/internal tickets and organize deliverables in the Project Repository.',
    whyItMatters:
      'Ensures issues and approved documents stay traceable.',
    route: '/project-repository',
    targetSelector: '[data-tour="menu-project_repository"]',
    sidebarGroupId: 'documents_finance',
    placement: 'right',
    permission: 'document.read',
    menuKey: 'project_repository',
  },

  // =========================================================================
  // 4. TEAM LEADER
  // =========================================================================
  {
    id: 'tl_dashboard',
    journey: 'team_leader',
    order: 1,
    title: 'Welcome to Team Leader Dashboard',
    description:
      'Track your squad’s active tasks, attendance check-ins, and daily delivery progress.',
    whyItMatters:
      'Helps you spot blocked teammates and balance workloads quickly.',
    route: '/dashboard/team-leader',
    targetSelector: '[data-tour="menu-dashboard_team_leader"]',
    sidebarGroupId: 'overview',
    placement: 'right',
    permission: 'dashboard.team_leader.view',
    menuKey: 'dashboard_team_leader',
  },
  {
    id: 'tl_projects',
    journey: 'team_leader',
    order: 2,
    title: 'Assigned Projects',
    description:
      'Review projects your team is assigned to, along with scope and timelines.',
    whyItMatters:
      'Provides context before delegating tasks to team members.',
    route: '/projects',
    targetSelector: '[data-tour="menu-projects"]',
    sidebarGroupId: 'project_task',
    placement: 'right',
    permission: 'project.read',
    menuKey: 'projects',
  },
  {
    id: 'tl_tasks',
    journey: 'team_leader',
    order: 3,
    title: 'Task Management & Discussions',
    description:
      'Assign tasks to team members, update statuses, and collaborate via task comments.',
    whyItMatters:
      'Keeps daily execution aligned without scattered messages.',
    route: '/tasks',
    targetSelector: '[data-tour="menu-tasks"]',
    sidebarGroupId: 'project_task',
    placement: 'right',
    permission: 'task.read',
    menuKey: 'tasks',
  },
  {
    id: 'tl_chat',
    journey: 'team_leader',
    order: 4,
    title: 'Team Chat',
    description:
      'Coordinate with your team in real-time project and task channels.',
    whyItMatters:
      'Fast communication resolves blockers before they delay deliverables.',
    route: '/chat',
    targetSelector: '[data-tour="menu-chat"]',
    sidebarGroupId: 'communication',
    placement: 'right',
    anyPermissions: ['chat.project', 'chat.task'],
    menuKey: 'chat',
  },
  {
    id: 'tl_timesheets',
    journey: 'team_leader',
    order: 5,
    title: 'Time Tracking & Timesheet Review',
    description:
      'Monitor team time entries and review timesheets for accuracy.',
    whyItMatters:
      'Ensures effort is properly attributed to the right tasks and projects.',
    route: '/timesheets',
    targetSelector: '[data-tour="menu-timesheets"]',
    sidebarGroupId: 'project_task',
    placement: 'right',
    permission: 'timesheet.read',
    menuKey: 'timesheets',
  },
  {
    id: 'tl_eod',
    journey: 'team_leader',
    order: 6,
    title: 'EOD Reports',
    description:
      'Submit your EOD summary and review daily progress updates from your team.',
    whyItMatters:
      'Creates a clear daily record of completed work and next-day priorities.',
    route: '/eod-reports',
    targetSelector: '[data-tour="menu-eod"]',
    sidebarGroupId: 'reports_analytics',
    placement: 'right',
    anyPermissions: ['eod.read', 'eod.read.team', 'eod.read.all'],
    menuKey: 'eod',
  },

  // =========================================================================
  // 5. EMPLOYEE
  // =========================================================================
  {
    id: 'emp_dashboard',
    journey: 'employee',
    order: 1,
    title: 'Welcome to Your Employee Dashboard',
    description:
      'See your daily check-in status, assigned tasks, leave balance, and upcoming meetings in one place.',
    whyItMatters:
      'Your daily hub to start work, stay organized, and track priorities.',
    route: '/dashboard/employee',
    targetSelector: '[data-tour="menu-dashboard_employee"]',
    sidebarGroupId: 'overview',
    placement: 'right',
    permission: 'dashboard.employee.view',
    menuKey: 'dashboard_employee',
  },
  {
    id: 'emp_attendance',
    journey: 'employee',
    order: 2,
    title: 'Attendance Check-In & Leave',
    description:
      'Check in/out each workday, view your leave balances, and submit leave requests.',
    whyItMatters:
      'Keeps your attendance logs accurate and ensures leave approvals go through smoothly.',
    route: '/attendance',
    targetSelector: '[data-tour="menu-attendance"]',
    sidebarGroupId: 'hr_attendance',
    placement: 'right',
    permission: 'attendance.read',
    menuKey: 'attendance',
  },
  {
    id: 'emp_tasks',
    journey: 'employee',
    order: 3,
    title: 'My Assigned Tasks & Discussions',
    description:
      'View tasks assigned to you, update their status as you progress, and post updates in task discussions.',
    whyItMatters:
      'Keeps your team leader and project manager informed without extra status meetings.',
    route: '/tasks',
    targetSelector: '[data-tour="menu-tasks"]',
    sidebarGroupId: 'project_task',
    placement: 'right',
    permission: 'task.read',
    menuKey: 'tasks',
  },
  {
    id: 'emp_time',
    journey: 'employee',
    order: 4,
    title: 'Time Tracking & Timesheets',
    description:
      'Log hours against your assigned tasks and submit your weekly timesheets.',
    whyItMatters:
      'Accurate time logs help measure project progress and effort.',
    route: '/time-tracking',
    targetSelector: '[data-tour="menu-time_tracking"]',
    sidebarGroupId: 'project_task',
    placement: 'right',
    permission: 'time_entry.read',
    menuKey: 'time_tracking',
  },
  {
    id: 'emp_chat',
    journey: 'employee',
    order: 5,
    title: 'Team Chat & Meetings',
    description:
      'Collaborate with teammates in Team Chat and join scheduled project meetings.',
    whyItMatters:
      'Keeps all work conversations in one searchable place.',
    route: '/chat',
    targetSelector: '[data-tour="menu-chat"]',
    sidebarGroupId: 'communication',
    placement: 'right',
    anyPermissions: ['chat.project', 'chat.task'],
    menuKey: 'chat',
  },
  {
    id: 'emp_eod',
    journey: 'employee',
    order: 6,
    title: 'EOD Reports',
    description:
      'Submit your End-of-Day report summarizing completed work and blockers.',
    whyItMatters:
      'Closes out your workday cleanly and keeps leadership aligned.',
    route: '/eod-reports',
    targetSelector: '[data-tour="menu-eod"]',
    sidebarGroupId: 'reports_analytics',
    placement: 'right',
    anyPermissions: ['eod.read', 'eod.read.team', 'eod.read.all'],
    menuKey: 'eod',
  },
  {
    id: 'emp_notifications_profile',
    journey: 'employee',
    order: 7,
    title: 'Notifications & Your Profile',
    description:
      'Check real-time task/leave alerts here, and click your avatar to view or update your profile.',
    whyItMatters:
      'Ensures you never miss mentions, approvals, or profile updates.',
    route: '/dashboard/employee',
    targetSelector: '[data-tour="notifications-button"]',
    placement: 'bottom',
  },

  // =========================================================================
  // 6. CLIENT PORTAL (Strictly isolated from internal modules)
  // =========================================================================
  {
    id: 'client_dashboard',
    journey: 'client',
    order: 1,
    title: 'Welcome to the WorkSphere Client Portal',
    description:
      'Track your active projects, milestone progress, open support tickets, and shared deliverables.',
    whyItMatters:
      'Gives you transparent, real-time visibility into your engagement with our team.',
    route: '/client-portal',
    targetSelector: '[data-tour="menu-client_portal"]',
    sidebarGroupId: 'organization',
    placement: 'right',
    permission: 'client_portal.view',
    menuKey: 'client_portal',
  },
  {
    id: 'client_tickets',
    journey: 'client',
    order: 2,
    title: 'Support & Request Tickets',
    description:
      'Raise new support tickets, track resolution status, and communicate with your delivery team.',
    whyItMatters:
      'Every request gets a tracked ticket ID and timely status updates.',
    route: '/tickets',
    targetSelector: '[data-tour="menu-tickets"]',
    sidebarGroupId: 'project_task',
    placement: 'right',
    permission: 'ticket.read',
    menuKey: 'tickets',
  },
  {
    id: 'client_documents',
    journey: 'client',
    order: 3,
    title: 'Project Documents',
    description:
      'Access approved project documents, proposals, and deliverables shared with your organization.',
    whyItMatters:
      'Keeps all project files organized and easy to download anytime.',
    route: '/project-repository',
    targetSelector: '[data-tour="menu-project_repository"]',
    sidebarGroupId: 'documents_finance',
    placement: 'right',
    permission: 'document.read',
    menuKey: 'project_repository',
  },
  {
    id: 'client_notifications',
    journey: 'client',
    order: 4,
    title: 'Notifications & Help',
    description:
      'Stay updated on ticket replies and project milestones, or click Help anytime to replay this guide.',
    whyItMatters:
      'Keeps you informed without needing to chase status emails.',
    route: '/client-portal',
    targetSelector: '[data-tour="help-button"]',
    placement: 'bottom',
  },
];

export const getPermittedTourSteps = (
  journey: OnboardingJourney,
  hasPermission: (key: string) => boolean,
  hasAnyPermission: (keys: string[]) => boolean,
  hasMenuKey: (menuKey: string) => boolean
): OnboardingTourStep[] => {
  return ALL_TOUR_STEPS.filter((step) => {
    if (step.journey !== journey) return false;
    if (step.menuKey && !hasMenuKey(step.menuKey)) return false;
    if (step.permission && !hasPermission(step.permission)) return false;
    if (step.anyPermissions && !hasAnyPermission(step.anyPermissions)) return false;
    return true;
  }).sort((a, b) => a.order - b.order);
};

const PAGE_HELP_MAP: Array<{ prefix: string; guide: PageHelpGuide }> = [
  {
    prefix: '/dashboard',
    guide: {
      title: 'Dashboard Overview',
      summary:
        'Your role-tailored command center showing live metrics, upcoming work, and quick actions.',
      tips: [
        'Use the top Help button to track your Getting Started checklist.',
        'Click cards or summary counters to jump directly into pending items.',
      ],
    },
  },
  {
    prefix: '/departments',
    guide: {
      title: 'Departments',
      summary:
        'Organize your company into functional units before adding employees and assigning leads.',
      tips: [
        'Create at least one active department before onboarding employees.',
        'Assign a department head once employee profiles are created.',
      ],
      recommendedOrder: 'Recommended early setup step (before Employee Creation).',
    },
  },
  {
    prefix: '/roles',
    guide: {
      title: 'Roles & Permissions',
      summary:
        'Define fine-grained module permissions and sidebar menu visibility for each role.',
      tips: [
        'Verify permissions before inviting new users.',
        'Client roles should only retain Client Portal, Tickets, Documents, and Notifications.',
      ],
      recommendedOrder: 'Configure roles before activating employee or client accounts.',
    },
  },
  {
    prefix: '/employees',
    guide: {
      title: 'Employees & Invitations',
      summary:
        'Manage employee records, department/role assignments, and account activation invitations.',
      tips: [
        'Link each employee to an active department and role.',
        'Send an invitation link so the employee can activate their WorkSphere login.',
      ],
      recommendedOrder: 'Required before assigning people to projects or tasks.',
    },
  },
  {
    prefix: '/clients',
    guide: {
      title: 'Client Master',
      summary:
        'Maintain client organizations and client portal contacts for external engagements.',
      tips: [
        'Create the client record before creating client-linked projects.',
        'Add client contacts to grant them isolated Client Portal access.',
      ],
    },
  },
  {
    prefix: '/projects',
    guide: {
      title: 'Project Master',
      summary:
        'Create and manage internal or client-facing projects, timelines, and project managers.',
      tips: [
        'Assign a Project Manager and link a Client (if applicable).',
        'After creating a project, open Project Assignments to add team members.',
      ],
    },
  },
  {
    prefix: '/project-assignments',
    guide: {
      title: 'Project Assignments',
      summary:
        'Allocate employees and team leaders to specific projects.',
      tips: [
        'Assigned members automatically get access to project tasks, chat, and repositories.',
      ],
    },
  },
  {
    prefix: '/tasks',
    guide: {
      title: 'Tasks & Discussions',
      summary:
        'Break projects into trackable tasks, assign owners, update statuses, and discuss progress.',
      tips: [
        'Update task status as you move work from To Do to In Progress and Done.',
        'Use task discussions to keep feedback attached to the deliverable.',
      ],
    },
  },
  {
    prefix: '/hr-config',
    guide: {
      title: 'HR & Attendance Configuration',
      summary:
        'Configure working days, weekly offs, attendance rules, and leave policies.',
      tips: [
        'Save leave types and working-day rules so employees can check in and apply for leave.',
      ],
    },
  },
  {
    prefix: '/holidays',
    guide: {
      title: 'Holiday Calendar',
      summary:
        'Maintain official holidays so attendance and leave calculations stay accurate.',
      tips: [
        'Add upcoming company holidays at the start of each year or quarter.',
      ],
    },
  },
  {
    prefix: '/attendance',
    guide: {
      title: 'Attendance & Leave',
      summary:
        'Daily check-in/check-out, attendance history, leave balance, and leave applications.',
      tips: [
        'Check in at the start of your shift and check out when finishing work.',
        'Check your available leave balance before submitting a leave request.',
      ],
    },
  },
  {
    prefix: '/time-tracking',
    guide: {
      title: 'Time Tracking',
      summary: 'Log hours spent on projects and tasks.',
      tips: [
        'Record time daily so your weekly timesheets are ready for review.',
      ],
    },
  },
  {
    prefix: '/timesheets',
    guide: {
      title: 'Timesheets',
      summary: 'Compile, submit, and review weekly work hours across projects.',
      tips: [
        'Submit your timesheet at the end of the week for manager approval.',
      ],
    },
  },
  {
    prefix: '/eod-reports',
    guide: {
      title: 'EOD Reports',
      summary: 'Share daily accomplishments, blockers, and next-day plans.',
      tips: [
        'Keep EOD updates concise and linked to active tasks or projects.',
      ],
    },
  },
  {
    prefix: '/client-portal',
    guide: {
      title: 'Client Portal',
      summary: 'View your active projects, progress summaries, tickets, and shared documents.',
      tips: [
        'Use Tickets to raise requests and Project Repository to download shared deliverables.',
      ],
    },
  },
];

export const getPageHelpGuide = (
  pathname: string,
  journey?: OnboardingJourney
): PageHelpGuide => {
  const match = PAGE_HELP_MAP.find((entry) => pathname.startsWith(entry.prefix));
  if (match) {
    return match.guide;
  }

  return {
    title: journey ? `${JOURNEY_LABELS[journey]} Guide` : 'WorkSphere Help',
    summary:
      'Use the Getting Started checklist to see recommended setup steps or replay your role-specific guided tour.',
    tips: [
      'Click "Replay Guided Tour" to walk through your key modules step by step.',
      'Use the sidebar categories to switch between modules you have permission to access.',
    ],
  };
};
