# WorkSphere Enterprise Expansion — Implementation Plan & Progress

> **Baseline Audit Date**: 2026-12-01  
> **Stack**: React 19 + TypeScript + Redux Toolkit + Material UI v6 + React Router v7 (Frontend) | Node.js + Express + TypeScript + MongoDB/Mongoose + Redis + BullMQ + Socket.IO + AWS S3 (Backend)

---

## 1. Existing Codebase Audit Summary

### Preserved Working Modules
- **Authentication & Security**: JWT access + refresh token rotation, HttpOnly cookies + CSRF (`ws_csrf_token`), `authenticate` & `verifyCsrf` middlewares, `requirePermissions` & `requireAnyPermission` RBAC middlewares, `AccessService` (`backend/src/services/access.service.ts`).
- **Centralized Menu Registry (Baseline)**: `backend/src/config/menuRegistry.ts`, `GET /api/v1/meta/menus`, `frontend/src/config/menuRegistry.tsx`, `MainLayout.tsx`, `RolesPage.tsx`.
- **Organization**: `Employee.model.ts`, `Department.model.ts`, `EmployeesPage.tsx`, `DepartmentsPage.tsx`, `EmployeeDetailsDialog.tsx`.
- **Project & Task Management**: `Project.model.ts`, `Task.model.ts`, `TaskStatusHistory.model.ts`, `TaskComment.model.ts`, `TaskAttachment.model.ts`, `projectProgress.service.ts`, `ProjectsPage.tsx`, `TasksPage.tsx`, `TaskDetailsPage.tsx`, `KanbanBoard.tsx`.
- **HR & Attendance**: `Attendance.model.ts`, `LeaveType.model.ts`, `LeaveRequest.model.ts`, `EmployeeLeaveBalance.model.ts`, `LeaveBalanceTransaction.model.ts`, `Holiday.model.ts`, `attendanceMaster.service.ts`, `leaveAccrual.service.ts`, `hrConfig.service.ts`, `AttendanceLeavePage.tsx`, `AttendanceMasterPage.tsx`, `HrConfigurationPage.tsx`.
- **Communication & Notifications**: `Chat.model.ts`, `Notification.model.ts`, `socket.ts`, `ChatPage.tsx`, `NotificationsPage.tsx`.
- **Reports & Admin**: `Eod.model.ts`, `AuditLog.model.ts`, `ConfigurationAuditLog.model.ts`, `EodReportsPage.tsx`, `AnalyticsPage.tsx`, `RolesPage.tsx`, `AuditLogsPage.tsx`.
- **Infrastructure**: `BullMQ` (`jobs/queues.ts`, `jobs/workers.ts`, `jobs/dispatcher.ts`), `Redis` (`config/redis.ts`, `cache.service.ts`), `AWS S3` (`storage.service.ts`).

### Identified Dependencies Across Phases
- **Phase 1 (Menu & RBAC)** → Foundation for all subsequent modules (auto-registration in Sidebar + Roles & Permissions, deny-by-default).
- **Phase 2 (Client Master)** → Required before **Phase 3 (Project Master client association)**, **Phase 7 (Ticketing)**, **Phase 9 (Client Meetings)**, **Phase 10 (Client Document Sharing)**, and **Phase 14 (Client Portal)**.
- **Phase 3 (Project Master)** & **Phase 4 (Project Assignments)** → Required before **Phase 5 (Time Tracking)** and **Phase 15 (Resource/Project Analytics)**.
- **Phase 5 (Time Tracking)** → Required before **Phase 6 (Timesheets)** and **Phase 15 (Time Tracking Analytics)**.
- **Phase 8 (HR Enhancements)** → Extends existing `Holiday.model.ts`, `hrConfig.service.ts`, and `Employee.model.ts` (avoiding duplicate collections).
- **Phase 12 (Notifications)** & **Phase 13 (PWA)** → Builds on existing `Notification.model.ts`, `socket.ts`, `BullMQ`, and `auth.service.ts` refresh tokens.

---

## 2. Master Phase Checklist

- [x] **Phase 1** – Architecture Audit and Menu Reorganization
- [x] **Phase 2** – Client Master
- [x] **Phase 3** – Project Master Enhancement
- [x] **Phase 4** – Project Assignments and Resource Management
- [x] **Phase 5** – Time Tracking
- [x] **Phase 6** – Timesheet Management
- [x] **Phase 7** – Ticketing System
- [x] **Phase 8** – HR Enhancements (Attendance, Holiday Calendar, Birthdays & Anniversaries)
- [x] **Phase 9** – Meetings and Events Recorder
- [x] **Phase 10** – Project Repository
- [x] **Phase 11** – Reimbursements
- [x] **Phase 12** – Notifications and Reminders
- [x] **Phase 13** – Progressive Web Application (PWA)
- [x] **Phase 14** – Client Portal
- [x] **Phase 15** – Dashboards and Analytics
- [x] **Phase 16** – Final Integration and Security

---

## 3. Phase 1 – Architecture Audit and Menu Reorganization

### Existing Functionality Discovered
- `backend/src/config/menuRegistry.ts` and `frontend/src/config/menuRegistry.tsx` already implement a centralized menu registry with 7 categories and 13 active menu items.
- `MainLayout.tsx` renders collapsible, `localStorage`-persisted categories with auto-expansion for the active route and hides empty categories.
- `RolesPage.tsx` consumes the exact same registry for `Side Menu Access (X / Y enabled)`, category tri-state checkboxes, category `Allow All` / `Remove All`, and global `Allow All Menus` / `Remove All Menus`.

### New / Enhanced Functionality Implemented
- Extended `MenuItemDef` (backend) and `MenuItemConfig` (frontend) with optional `parentId?: string` (submenu support) and `portal?: 'internal' | 'client'` (default `'internal'`, preparing for Client Portal separation).
- Aligned category and item labels with the enterprise hierarchy (`Project & Work Management`, `Communication & Collaboration`, `Project Master`, `Notifications & Reminders`).
- Registered `notifications` (`Notifications & Reminders`, `/notifications`) in the centralized registry under `communication` (deny-by-default for existing roles until granted via Roles & Permissions; top-bar bell popover continues working).
- Strengthened `validateMenuRegistry()` on both backend and frontend to validate `id`, `route` prefix `/`, `groupId`, `order`, `parentId` references, and `portal` values.
- Added backend `menuKeys` validation in `RoleService` (`backend/src/services/role.service.ts`) against `MENU_ITEMS` (preserving legacy `'leave'` key for backward compatibility).

### Files Changed
- `backend/src/config/menuRegistry.ts`
- `backend/src/services/role.service.ts`
- `backend/src/tests/menuRegistry.unit.test.ts`
- `frontend/src/config/menuRegistry.tsx`
- `WORKSPHERE_ENTERPRISE_EXPANSION_PROGRESS.md`

### Verification & Known Issues
- `backend` build (`npm --prefix backend run build` / `tsc`): **Passed** (exit code 0).
- `frontend` build (`npm --prefix frontend run build` / `tsc -b && vite build`): **Passed** (exit code 0).
- `backend` unit tests (`npm --prefix backend test -- --runInBand src/tests/menuRegistry.unit.test.ts`): **Passed** (4/4 tests passing).
- **Known Environment Note**: Integration tests using `setupTestDb()` (`menuRegistry.test.ts` and DB-connected suites) require MongoDB network access, which is unavailable in the offline sandbox; `menuRegistry.unit.test.ts` verifies registry integrity, `GET /api/v1/meta/menus`, `isKnownMenuKey`, and unauthenticated RBAC rejection offline.

---

## 4. Phase 2 – Client Master

### New Functionality Implemented
- **Schema & Repository**: Created `Client.model.ts` (`clients` collection) with `clientId` (unique uppercase, auto-generated `CLT-0001` when omitted), `companyName` + `companyNameNormalized` (case-insensitive uniqueness), `clientType`, `primaryContactPerson`, `contactEmail`, primary & alternate phone numbers (country code + number + E.164), `billingAddress`, `registeredAddress`, `taxInfo` (GST/PAN/Tax ID), `website`, `industry`, `accountManagerId`, `status` (`active`, `onboarding`, `inactive`, `archived`), `documents`, `communicationHistory`, and `notes`.
- **Service, Controller & Routes**: Implemented `/api/v1/clients` (`GET /`, `GET /export`, `GET /:id`, `GET /:id/projects`, `GET /:id/history`, `POST /`, `PATCH /:id`, `PATCH /:id/status`, `POST /:id/notes`, `POST /:id/documents`) with `normalizeAndValidatePhone`, duplicate `companyName`/`clientId` checks (allowing shared contact emails across distinct companies), and `AuditLog` tracking.
- **Permissions & Menu Registry**: Added `client.read`, `client.create`, `client.update`, `client.delete`, `client.export` in `backend/src/config/permissions.ts` (granted to `super_admin` by default; deny-by-default for other roles) and registered `clients` (`Client Master`, `/clients`) in both backend and frontend `menuRegistry`.
- **Frontend**: Created `clientService.ts` and `ClientsPage.tsx` with search, status/type filters, CSV export, tabbed Create/Edit dialog, status toggle confirmation, and tabbed Client Details dialog (Overview, Projects, Communication History, Documents, Activity History). Wired `/clients` in `App.tsx` behind `PermissionRoute`.

### Files Changed
- `backend/src/config/permissions.ts`
- `backend/src/config/menuRegistry.ts`
- `backend/src/models/Client.model.ts`
- `backend/src/models/index.ts`
- `backend/src/repositories/client.repository.ts`
- `backend/src/validators/client.validator.ts`
- `backend/src/services/client.service.ts`
- `backend/src/controllers/client.controller.ts`
- `backend/src/routes/client.routes.ts`
- `backend/src/routes/index.ts`
- `backend/src/tests/client.unit.test.ts`
- `backend/src/tests/menuRegistry.test.ts`
- `backend/src/tests/menuRegistry.unit.test.ts`
- `frontend/src/config/menuRegistry.tsx`
- `frontend/src/components/common/StatusChip.tsx`
- `frontend/src/services/clientService.ts`
- `frontend/src/pages/clients/ClientsPage.tsx`
- `frontend/src/pages/admin/RolesPage.tsx`
- `frontend/src/App.tsx`

### Verification & Known Issues
- `backend` build (`npm --prefix backend run build` / `tsc`): **Passed** (exit code 0).
- `frontend` build (`npm --prefix frontend run build` / `tsc -b && vite build`): **Passed** (exit code 0).
- `backend` unit tests (`npm --prefix backend test -- --runInBand src/tests/menuRegistry.unit.test.ts src/tests/client.unit.test.ts`): **Passed** (7/7 tests passing).
- **Note**: Run `npm --prefix backend run db:seed` in your connected environment to sync the new `client.*` permissions and `super_admin` `clients` menu key into MongoDB.

---

## 5. Phase 3 – Project Master Enhancement

### Existing Functionality Discovered
- `Project.model.ts`, `projectProgress.service.ts`, `project.service.ts`, and `ProjectsPage.tsx` already computed progress centrally from completed tasks and ignored manual progress overrides.

### New Functionality Implemented
- **Client Association & Extended Project Fields**: Extended `Project.model.ts` (`clientId` ref `'Client'`, `not_started` status, `actualCompletionDate`, `estimatedHours`, `technologyCategory`, `repositoryUrl`, `excludeCancelledInProgress`, `autoCompleteOn100`) and populated `clientId` in `project.repository.ts`.
- **Project Milestones**: Created `ProjectMilestone.model.ts` (`project_milestones` collection) and added `GET/POST /api/v1/projects/:id/milestones`, `PATCH/DELETE /api/v1/projects/:id/milestones/:milestoneId` with RBAC, project-lead authorization, and `AuditLog` tracking.
- **Policy-Driven Progress & Analytics Foundation**: Updated `projectProgress.service.ts` (`computeProjectProgress`) to respect `excludeCancelledInProgress` and `autoCompleteOn100` (never auto-closing unless explicitly enabled, and never counting `in_review` or non-completed tasks), and added `GET /api/v1/projects/:id/analytics` returning task status breakdown, overdue count, and milestone summary.
- **Frontend**: Updated `projectFormSchema`, `projectService.ts`, `StatusChip.tsx`, and `ProjectsPage.tsx` with Client selector & filter, `not_started` status, estimated hours, technology category, repository URL, progress policy checkboxes, and a 3-tab Project Details dialog (Overview, Milestones, Analytics).

### Files Changed
- `backend/src/models/Project.model.ts`
- `backend/src/models/ProjectMilestone.model.ts`
- `backend/src/models/index.ts`
- `backend/src/repositories/project.repository.ts`
- `backend/src/services/projectProgress.service.ts`
- `backend/src/services/project.service.ts`
- `backend/src/validators/project.validator.ts`
- `backend/src/controllers/project.controller.ts`
- `backend/src/routes/project.routes.ts`
- `backend/src/tests/projectMaster.unit.test.ts`
- `frontend/src/components/common/StatusChip.tsx`
- `frontend/src/validators/schemas.ts`
- `frontend/src/services/projectService.ts`
- `frontend/src/pages/projects/ProjectsPage.tsx`

### Verification Results
- `backend` build (`npm --prefix backend run build` / `tsc`): **Passed** (exit code 0).
- `frontend` build (`npm --prefix frontend run build` / `tsc -b && vite build`): **Passed** (exit code 0).
- `backend` unit tests (`npm --prefix backend test -- --runInBand src/tests/menuRegistry.unit.test.ts src/tests/client.unit.test.ts src/tests/projectMaster.unit.test.ts`): **Passed** (10/10 tests passing).

---

## 6. Phase 4 – Project Assignments and Resource Management

### New Functionality Implemented
- **Permissions & Menu Registry**: Added `project.assignment.read` and `project.assignment.manage` in `backend/src/config/permissions.ts` (granted to `super_admin`; deny-by-default for other roles) and registered `project_assignments` (`Project Assignments`, `/project-assignments`) under `Project & Work Management` in both backend and frontend `menuRegistry`.
- **Schema & Repository**: Created `ProjectAssignment.model.ts` (`project_assignments` collection) with `projectId`, `employeeId`, `assignedRole`, `startDate`, `expectedEndDate`, `actualEndDate`, `allocationPercentage`, `estimatedWorkingHours`, `responsibilities`, `status` (`planned`, `active`, `paused`, `completed`, `cancelled`), `assignedBy`, and embedded `history` audit trail.
- **Resource Allocation Service & APIs**: Implemented `/api/v1/project-assignments` (`GET /`, `GET /capacity`, `GET /employee/:employeeId/capacity`, `GET /:id`, `POST /`, `PATCH /:id`). Computes weekly capacity from `settingsService.getWorkingDaysSchedule()` (`computeWeeklyScheduleHours`), classifies utilization (`over_allocated`, `optimal`, `under_utilized`, `unallocated`), prevents duplicate active/planned assignments on the same project, emits over-allocation warnings, syncs `Project.memberIds`, and logs all changes to `AuditLog`.
- **Frontend**: Created `projectAssignmentService.ts` and `ProjectAssignmentsPage.tsx` with 2 tabs (**Assignments** and **Resource Capacity & Utilization**), live employee allocation preview & over-allocation warnings, upcoming deadline filters, and assignment history dialog. Wired `/project-assignments` in `App.tsx` behind `PermissionRoute`.

### Files Changed
- `backend/src/config/permissions.ts`
- `backend/src/config/menuRegistry.ts`
- `backend/src/models/ProjectAssignment.model.ts`
- `backend/src/models/index.ts`
- `backend/src/repositories/projectAssignment.repository.ts`
- `backend/src/validators/projectAssignment.validator.ts`
- `backend/src/services/projectAssignment.service.ts`
- `backend/src/controllers/projectAssignment.controller.ts`
- `backend/src/routes/projectAssignment.routes.ts`
- `backend/src/routes/index.ts`
- `backend/src/tests/projectAssignment.unit.test.ts`
- `backend/src/tests/menuRegistry.test.ts`
- `backend/src/tests/menuRegistry.unit.test.ts`
- `frontend/src/config/menuRegistry.tsx`
- `frontend/src/components/common/StatusChip.tsx`
- `frontend/src/services/projectAssignmentService.ts`
- `frontend/src/pages/projects/ProjectAssignmentsPage.tsx`
- `frontend/src/App.tsx`

### Verification Results
- `backend` build (`npm --prefix backend run build` / `tsc`): **Passed** (exit code 0).
- `frontend` build (`npm --prefix frontend run build` / `tsc -b && vite build`): **Passed** (exit code 0).
- `backend` unit tests (`npm --prefix backend test -- --runInBand src/tests/menuRegistry.unit.test.ts src/tests/client.unit.test.ts src/tests/projectMaster.unit.test.ts src/tests/projectAssignment.unit.test.ts`): **Passed** (14/14 tests passing).

---

## 7. Phase 5 – Time Tracking

### New Functionality Implemented
- **Permissions & Menu Registry**: Added `time_entry.read`, `time_entry.create`, `time_entry.update`, `time_entry.read.team`, and `time_entry.approve` in `backend/src/config/permissions.ts` (granted to `super_admin`; deny-by-default for other roles) and registered `time_tracking` (`Time Tracking`, `/time-tracking`) under `Project & Work Management` in both backend and frontend `menuRegistry`.
- **Models & Repository**: Created `ActiveTimer.model.ts` (`active_timers`, unique `employeeId` preventing multiple active timers per employee) and `TimeEntry.model.ts` (`time_entries`, UTC timestamps + `Asia/Kolkata` `dateKey`, `clientRequestId` idempotency, `editHistory` audit trail).
- **Time Tracking Service & APIs**: Implemented `/api/v1/time-tracking` (`GET/POST /timer`, `/timer/start`, `/timer/pause`, `/timer/resume`, `/timer/stop`, `GET /summary`, `GET/POST /entries`, `PATCH /entries/:id`, `PATCH /entries/:id/review`) with backend timer persistence, Socket.IO `timer:updated` sync, overlap validation, immutability for approved/timesheet-locked entries, and manager approve/reject workflow.
- **Frontend**: Created `timeTrackingService.ts` and `TimeTrackingPage.tsx` with live ticking backend-persisted timer bar (Start/Pause/Resume/Stop), Today/Weekly/Monthly/Billable summary cards, **My Time Entries**, **Project Breakdown**, and **Team Time & Approvals** tabs, plus manual entry & edit dialogs. Wired `/time-tracking` in `App.tsx` behind `PermissionRoute`.

### Files Changed
- `backend/src/config/permissions.ts`
- `backend/src/config/menuRegistry.ts`
- `backend/src/models/ActiveTimer.model.ts`
- `backend/src/models/TimeEntry.model.ts`
- `backend/src/models/index.ts`
- `backend/src/repositories/timeEntry.repository.ts`
- `backend/src/validators/timeTracking.validator.ts`
- `backend/src/services/timeTracking.service.ts`
- `backend/src/controllers/timeTracking.controller.ts`
- `backend/src/routes/timeTracking.routes.ts`
- `backend/src/routes/index.ts`
- `backend/src/tests/timeTracking.unit.test.ts`
- `backend/src/tests/menuRegistry.test.ts`
- `backend/src/tests/menuRegistry.unit.test.ts`
- `frontend/src/config/menuRegistry.tsx`
- `frontend/src/services/timeTrackingService.ts`
- `frontend/src/pages/time/TimeTrackingPage.tsx`
- `frontend/src/pages/admin/RolesPage.tsx`
- `frontend/src/App.tsx`

### Verification Results
- `backend` build (`npm --prefix backend run build` / `tsc`): **Passed** (exit code 0).
- `frontend` build (`npm --prefix frontend run build` / `tsc -b && vite build`): **Passed** (exit code 0).
- `backend` unit tests (`npm --prefix backend test -- --runInBand src/tests/menuRegistry.unit.test.ts src/tests/client.unit.test.ts src/tests/projectMaster.unit.test.ts src/tests/projectAssignment.unit.test.ts src/tests/timeTracking.unit.test.ts`): **Passed** (18/18 tests passing).

---

## 8. Phase 6 – Timesheet Management

### New Functionality Implemented
- **Permissions & Menu Registry**: Added `timesheet.read`, `timesheet.submit`, `timesheet.read.team`, and `timesheet.approve` in `backend/src/config/permissions.ts` (granted to `super_admin`; deny-by-default for other roles) and registered `timesheets` (`Timesheets`, `/timesheets`) under `Project & Work Management` in both backend and frontend `menuRegistry`.
- **Model & Repository**: Created `Timesheet.model.ts` (`timesheets` collection) with unique `(employeeId, periodType, periodStart, periodEnd)` index, `projectBreakdown`, `totalMinutes`, `billableMinutes`, `nonBillableMinutes`, `status` (`draft`, `submitted`, `approved`, `rejected`, `resubmitted`), and `approvalHistory`.
- **Timesheet Service & APIs**: Implemented `/api/v1/timesheets` (`GET /`, `GET /:id`, `POST /generate`, `POST /:id/submit`, `PATCH /:id/review`, `POST /:id/reopen`). Supports `daily`, `weekly` (Mon–Sun), and `monthly` periods, locks linked `TimeEntry` records upon submission, notifies reporting managers and employees, and enforces an explicit `reopen` workflow with mandatory reason for approved timesheets.
- **Frontend**: Created `timesheetService.ts` and `TimesheetsPage.tsx` with period generator bar, **My Timesheets** & **Team Approvals** tabs, Timesheet Detail & Submission dialog (project breakdown + included entries), and Reject / Reopen reason dialogs. Wired `/timesheets` in `App.tsx` behind `PermissionRoute`.

### Files Changed
- `backend/src/config/permissions.ts`
- `backend/src/config/menuRegistry.ts`
- `backend/src/models/Timesheet.model.ts`
- `backend/src/models/index.ts`
- `backend/src/repositories/timesheet.repository.ts`
- `backend/src/validators/timesheet.validator.ts`
- `backend/src/services/timesheet.service.ts`
- `backend/src/controllers/timesheet.controller.ts`
- `backend/src/routes/timesheet.routes.ts`
- `backend/src/routes/index.ts`
- `backend/src/tests/timesheet.unit.test.ts`
- `backend/src/tests/menuRegistry.test.ts`
- `backend/src/tests/menuRegistry.unit.test.ts`
- `frontend/src/config/menuRegistry.tsx`
- `frontend/src/components/common/StatusChip.tsx`
- `frontend/src/services/timesheetService.ts`
- `frontend/src/pages/time/TimesheetsPage.tsx`
- `frontend/src/pages/admin/RolesPage.tsx`
- `frontend/src/App.tsx`

### Verification Results
- `backend` build (`npm --prefix backend run build` / `tsc`): **Passed** (exit code 0).
- `frontend` build (`npm --prefix frontend run build` / `tsc -b && vite build`): **Passed** (exit code 0).
- `backend` unit tests (`npm --prefix backend test -- --runInBand src/tests/menuRegistry.unit.test.ts src/tests/client.unit.test.ts src/tests/projectMaster.unit.test.ts src/tests/projectAssignment.unit.test.ts src/tests/timeTracking.unit.test.ts src/tests/timesheet.unit.test.ts`): **Passed** (22/22 tests passing).

---

## 9. Phase 7 – Ticketing System

### New Functionality Implemented
- **Permissions & Menu Registry**: Added `ticket.read`, `ticket.create`, `ticket.update`, `ticket.assign`, and `ticket.internal_notes` in `backend/src/config/permissions.ts` (granted to `super_admin`; deny-by-default for other roles) and registered `tickets` (`Ticketing System`, `/tickets`) under `Project & Work Management` in both backend and frontend `menuRegistry`.
- **Model & Repository**: Created `Ticket.model.ts` (`tickets` collection) with auto-generated unique `ticketId` (`TKT-0001`), `category`, `priority`, `status` (`open`, `assigned`, `in_progress`, `waiting_for_response`, `on_hold`, `resolved`, `closed`, `reopened`), `projectId`, `clientId`, `slaMinutes`, `slaDueAt`, `escalated`, `resolutionDetails`, `reopenCount`, `comments` (`isInternal` staff-only flag), and `history`.
- **Ticket Service & APIs**: Implemented `/api/v1/tickets` (`GET /`, `GET /:id`, `POST /`, `PATCH /:id`, `PATCH /:id/assign`, `POST /:id/escalate`, `POST /:id/comments`) supporting `my`, `assigned`, `project`, `client`, `overdue`, `resolved`, and `all` views, SLA calculation (`computeSlaDueAt`, `isTicketOverdue`), internal note stripping for unauthorized users, notifications, and `AuditLog` tracking.
- **Frontend**: Created `ticketService.ts` and `TicketsPage.tsx` with 7 queue tabs, search/status/priority filters, SLA overdue badges, Raise Ticket dialog, and 3-tab Ticket Detail dialog (Details & Workflow, Comments with Internal Note toggle, History). Wired `/tickets` in `App.tsx` behind `PermissionRoute`.

### Files Changed
- `backend/src/config/permissions.ts`
- `backend/src/config/menuRegistry.ts`
- `backend/src/models/Ticket.model.ts`
- `backend/src/models/index.ts`
- `backend/src/repositories/ticket.repository.ts`
- `backend/src/validators/ticket.validator.ts`
- `backend/src/services/ticket.service.ts`
- `backend/src/controllers/ticket.controller.ts`
- `backend/src/routes/ticket.routes.ts`
- `backend/src/routes/index.ts`
- `backend/src/tests/ticket.unit.test.ts`
- `backend/src/tests/menuRegistry.test.ts`
- `backend/src/tests/menuRegistry.unit.test.ts`
- `frontend/src/config/menuRegistry.tsx`
- `frontend/src/components/common/StatusChip.tsx`
- `frontend/src/services/ticketService.ts`
- `frontend/src/pages/tickets/TicketsPage.tsx`
- `frontend/src/pages/admin/RolesPage.tsx`
- `frontend/src/App.tsx`

### Verification Results
- `backend` build (`npm --prefix backend run build` / `tsc`): **Passed** (exit code 0).
- `frontend` build (`npm --prefix frontend run build` / `tsc -b && vite build`): **Passed** (exit code 0).
- `backend` unit tests (`npm --prefix backend test -- --runInBand src/tests/menuRegistry.unit.test.ts src/tests/client.unit.test.ts src/tests/projectMaster.unit.test.ts src/tests/projectAssignment.unit.test.ts src/tests/timeTracking.unit.test.ts src/tests/timesheet.unit.test.ts src/tests/ticket.unit.test.ts`): **Passed** (26/26 tests passing).

---

## 10. Phase 8 – HR Enhancements

### Existing Functionality Reused
- Reused `Holiday.model.ts`, `hrConfig.service.ts`, `attendanceMaster.service.ts`, `leaveAccrual.service.ts`, and `Employee.model.ts` without duplicating collections.

### New Functionality Implemented
- **Permissions & Menu Registry**: Added `hr.celebrations.read` in `backend/src/config/permissions.ts` (granted to `super_admin`; deny-by-default for other roles) and registered `holidays` (`Holiday Calendar`, `/holidays`) and `celebrations` (`Work Anniversaries & Birthdays`, `/celebrations`) under `HR & Attendance Management` in both backend and frontend `menuRegistry`.
- **Employee & Holiday Schema Extensions**: Extended `Employee.model.ts` and `employee.validator.ts` with `dateOfBirth`, `hideBirthday` (privacy flag), `gender`, `personalEmail`, `workLocation`, `employeeType`, `emergencyContact`, `skills`, `certifications`, and `qualifications`. Extended `Holiday.model.ts` with `locations`.
- **Celebrations & Holiday Calendar APIs**: Created `celebrations.service.ts` (`computeYearsOfService`, `isMilestoneAnniversary`, `getCelebrations`) respecting `hideBirthday` privacy and `Asia/Kolkata` org date, and added `GET /api/v1/hr-config/holidays/calendar` and `GET /api/v1/hr-config/celebrations`.
- **Frontend**: Created `HolidayCalendarPage.tsx` (year/month/category filters, Paid/Optional badges, link to HR Config for admins) and `CelebrationsPage.tsx` (Today's Birthdays & Work Anniversaries, Upcoming 30 days, Milestone badges, Monthly Calendar). Wired `/holidays` and `/celebrations` in `App.tsx` behind `PermissionRoute`.

### Files Changed
- `backend/src/config/permissions.ts`
- `backend/src/config/menuRegistry.ts`
- `backend/src/models/Employee.model.ts`
- `backend/src/models/Holiday.model.ts`
- `backend/src/validators/employee.validator.ts`
- `backend/src/services/celebrations.service.ts`
- `backend/src/controllers/hrConfig.controller.ts`
- `backend/src/routes/hrConfig.routes.ts`
- `backend/src/tests/hrEnhancements.unit.test.ts`
- `backend/src/tests/menuRegistry.test.ts`
- `backend/src/tests/menuRegistry.unit.test.ts`
- `frontend/src/config/menuRegistry.tsx`
- `frontend/src/services/hrConfigService.ts`
- `frontend/src/pages/hr/HolidayCalendarPage.tsx`
- `frontend/src/pages/hr/CelebrationsPage.tsx`
- `frontend/src/App.tsx`

### Verification Results
- `backend` build (`npm --prefix backend run build` / `tsc`): **Passed** (exit code 0).
- `frontend` build (`npm --prefix frontend run build` / `tsc -b && vite build`): **Passed** (exit code 0).
- `backend` unit tests (`npm --prefix backend test -- --runInBand src/tests/menuRegistry.unit.test.ts src/tests/client.unit.test.ts src/tests/projectMaster.unit.test.ts src/tests/projectAssignment.unit.test.ts src/tests/timeTracking.unit.test.ts src/tests/timesheet.unit.test.ts src/tests/ticket.unit.test.ts src/tests/hrEnhancements.unit.test.ts`): **Passed** (30/30 tests passing).

---

## 11. Phase 9 – Meetings and Events Recorder

### New Functionality Implemented
- **Permissions & Menu Registry**: Added `meeting.read`, `meeting.manage`, and `events.read` in `backend/src/config/permissions.ts` (granted to `super_admin`; deny-by-default for other roles) and registered `meetings` (`Meetings`, `/meetings`) and `events_recorder` (`Events Recorder`, `/events-recorder`) under `Communication & Collaboration` in both backend and frontend `menuRegistry`.
- **Meetings Management**: Created `Meeting.model.ts` (`meetings` collection) with participants, attendance status, agenda, notes, action items, follow-up date, and explicit status (`scheduled`, `in_progress`, `completed`, `cancelled`, `rescheduled` — never auto-completed by time). Implemented `/api/v1/meetings` CRUD + action items + participant notifications + `AuditLog` tracking.
- **Events Recorder**: Created `OrganizationalEvent.model.ts` (`organizational_events` collection) and `eventsRecorder.service.ts` (`recordEvent`, `listEvents`) for transparent operational activity visibility (distinct from security `AuditLog`s, with zero covert surveillance), exposed at `GET /api/v1/events-recorder`.
- **Frontend**: Created `meetingAndEventsService.ts`, `MeetingsPage.tsx` (schedule dialog, status/type filters, detail dialog with Notes & Action Items), and `EventsRecorderPage.tsx` (filterable operational activity feed). Wired `/meetings` and `/events-recorder` in `App.tsx` behind `PermissionRoute`.

### Files Changed
- `backend/src/config/permissions.ts`
- `backend/src/config/menuRegistry.ts`
- `backend/src/models/Meeting.model.ts`
- `backend/src/models/OrganizationalEvent.model.ts`
- `backend/src/models/index.ts`
- `backend/src/validators/meetingAndEvents.validator.ts`
- `backend/src/services/eventsRecorder.service.ts`
- `backend/src/services/meeting.service.ts`
- `backend/src/controllers/meetingAndEvents.controller.ts`
- `backend/src/routes/meeting.routes.ts`
- `backend/src/routes/events.routes.ts`
- `backend/src/routes/index.ts`
- `backend/src/tests/meetingAndEvents.unit.test.ts`
- `backend/src/tests/menuRegistry.test.ts`
- `backend/src/tests/menuRegistry.unit.test.ts`
- `frontend/src/config/menuRegistry.tsx`
- `frontend/src/components/common/StatusChip.tsx`
- `frontend/src/services/meetingAndEventsService.ts`
- `frontend/src/pages/communication/MeetingsPage.tsx`
- `frontend/src/pages/communication/EventsRecorderPage.tsx`
- `frontend/src/pages/admin/RolesPage.tsx`
- `frontend/src/App.tsx`

### Verification Results
- `backend` build (`npm --prefix backend run build` / `tsc`): **Passed** (exit code 0).
- `frontend` build (`npm --prefix frontend run build` / `tsc -b && vite build`): **Passed** (exit code 0).
- `backend` unit tests (`npm --prefix backend test -- --runInBand src/tests/menuRegistry.unit.test.ts src/tests/client.unit.test.ts src/tests/projectMaster.unit.test.ts src/tests/projectAssignment.unit.test.ts src/tests/timeTracking.unit.test.ts src/tests/timesheet.unit.test.ts src/tests/ticket.unit.test.ts src/tests/hrEnhancements.unit.test.ts src/tests/meetingAndEvents.unit.test.ts`): **Passed** (33/33 tests passing).

---

## 12. Phase 10 – Project Repository

### New Functionality Implemented
- **Permissions & Menu Registry**: Added `document.read`, `document.upload`, and `document.manage` in `backend/src/config/permissions.ts` (granted to `super_admin`; deny-by-default for other roles). Added the `Documents & Finance` (`documents_finance`) category and registered `project_repository` (`Project Repository`, `/project-repository`) in both backend and frontend `menuRegistry`.
- **Storage & Models**: Extended `storage.service.ts` (`ALLOWED_UPLOAD_MIME_TYPES` for PDF, Office DOC/DOCX/XLS/XLSX/PPT/PPTX, Images, ZIP, plus `createPresignedDownloadUrl`). Created `ProjectFolder.model.ts` (`project_folders`) and `ProjectDocument.model.ts` (`project_documents` with `versions`, `currentVersion`, `clientVisible`, `isArchived`).
- **Service & APIs**: Implemented `/api/v1/project-repository` (`GET/POST /folders`, `GET/POST /documents`, `POST /documents/:id/versions`, `PATCH /documents/:id`, `GET /documents/:id/download`) with project access enforcement, S3 presigned download URLs, `AuditLog` tracking, and `eventsRecorderService` integration.
- **Frontend**: Created `projectRepositoryService.ts` and `ProjectRepositoryPage.tsx` with project selector, folder chips, MIME type & archived filters, S3 upload / URL upload, version history dialog, client sharing toggle, and archive/restore controls. Wired `/project-repository` in `App.tsx` behind `PermissionRoute`.

### Files Changed
- `backend/src/config/permissions.ts`
- `backend/src/config/menuRegistry.ts`
- `backend/src/models/ProjectFolder.model.ts`
- `backend/src/models/ProjectDocument.model.ts`
- `backend/src/models/index.ts`
- `backend/src/services/storage.service.ts`
- `backend/src/validators/projectRepository.validator.ts`
- `backend/src/services/projectRepository.service.ts`
- `backend/src/controllers/projectRepository.controller.ts`
- `backend/src/routes/projectRepository.routes.ts`
- `backend/src/routes/index.ts`
- `backend/src/tests/projectRepository.unit.test.ts`
- `backend/src/tests/menuRegistry.test.ts`
- `backend/src/tests/menuRegistry.unit.test.ts`
- `frontend/src/config/menuRegistry.tsx`
- `frontend/src/services/projectRepositoryService.ts`
- `frontend/src/pages/documents/ProjectRepositoryPage.tsx`
- `frontend/src/pages/admin/RolesPage.tsx`
- `frontend/src/App.tsx`

### Verification Results
- `backend` build (`npm --prefix backend run build` / `tsc`): **Passed** (exit code 0).
- `frontend` build (`npm --prefix frontend run build` / `tsc -b && vite build`): **Passed** (exit code 0).
- `backend` unit tests (`npm --prefix backend test -- --runInBand src/tests/menuRegistry.unit.test.ts src/tests/client.unit.test.ts src/tests/projectMaster.unit.test.ts src/tests/projectAssignment.unit.test.ts src/tests/timeTracking.unit.test.ts src/tests/timesheet.unit.test.ts src/tests/ticket.unit.test.ts src/tests/hrEnhancements.unit.test.ts src/tests/meetingAndEvents.unit.test.ts src/tests/projectRepository.unit.test.ts`): **Passed** (36/36 tests passing).

---

## 13. Phase 11 – Reimbursements

### New Functionality Implemented
- **Permissions & Menu Registry**: Added `reimbursement.read`, `reimbursement.create`, `reimbursement.read_team`, `reimbursement.approve`, and `reimbursement.pay` in `backend/src/config/permissions.ts` (granted to `super_admin`; deny-by-default for other roles) and registered `reimbursements` (`Reimbursements`, `/reimbursements`) under `Documents & Finance` (`documents_finance`) in both backend and frontend `menuRegistry` (25 active items across 8 categories).
- **Model, Repository & Validators**: Created `Reimbursement.model.ts` (`reimbursements` collection) with auto-generated unique `reimbursementId` (`RMB-0001`), categories (`travel`, `food`, `accommodation`, `transport`, `internet`, `office_supplies`, `other`), optional `projectId`, `expenseDate`, `amount`, `currency`, `receiptUrl`/`receiptS3Key`, `status` (`draft`, `submitted`, `under_review`, `approved`, `rejected`, `paid`), `paymentStatus`, `paymentReference`, and `approvalHistory`. Created `reimbursement.repository.ts` and `reimbursement.validator.ts`.
- **Service, Controller & Routes**: Implemented `/api/v1/reimbursements` (`GET /`, `GET /summary`, `POST /`, `POST /:id/submit`, `PATCH /:id/review`, `POST /:id/pay`) with strict status transitions (`isValidReimbursementTransition`), summary aggregation (`summarizeReimbursements`), notifications, and `AuditLog` tracking. Approved claims require an explicit payout step (`POST /:id/pay`) and are never auto-marked paid.
- **Frontend**: Created `reimbursementService.ts` and `ReimbursementsPage.tsx` with summary cards (`Total Claimed`, `Pending Review`, `Approved (Unpaid)`, `Paid Out`), **My Reimbursements** and **Approvals & Payments** tabs, status/category/search filters, Submit Expense dialog (with S3 receipt upload or URL), Review/Approve/Reject dialog, Record Payment dialog, and Claim History dialog. Added `under_review` and `paid` tones to `StatusChip.tsx` and wired `/reimbursements` in `App.tsx` behind `PermissionRoute`.

### Files Changed
- `backend/src/config/permissions.ts`
- `backend/src/config/menuRegistry.ts`
- `backend/src/models/Reimbursement.model.ts`
- `backend/src/models/index.ts`
- `backend/src/repositories/reimbursement.repository.ts`
- `backend/src/validators/reimbursement.validator.ts`
- `backend/src/services/reimbursement.service.ts`
- `backend/src/controllers/reimbursement.controller.ts`
- `backend/src/routes/reimbursement.routes.ts`
- `backend/src/routes/index.ts`
- `backend/src/tests/reimbursement.unit.test.ts`
- `backend/src/tests/menuRegistry.test.ts`
- `backend/src/tests/menuRegistry.unit.test.ts`
- `frontend/src/config/menuRegistry.tsx`
- `frontend/src/components/common/StatusChip.tsx`
- `frontend/src/services/reimbursementService.ts`
- `frontend/src/pages/finance/ReimbursementsPage.tsx`
- `frontend/src/pages/admin/RolesPage.tsx`
- `frontend/src/App.tsx`

### Verification Results
- `backend` build (`npm --prefix backend run build` / `tsc`): **Passed** (exit code 0).
- `frontend` build (`npm --prefix frontend run build` / `tsc -b && vite build`): **Passed** (exit code 0).
- `backend` unit tests (`npm --prefix backend test -- --runInBand src/tests/menuRegistry.unit.test.ts src/tests/client.unit.test.ts src/tests/projectMaster.unit.test.ts src/tests/projectAssignment.unit.test.ts src/tests/timeTracking.unit.test.ts src/tests/timesheet.unit.test.ts src/tests/ticket.unit.test.ts src/tests/hrEnhancements.unit.test.ts src/tests/meetingAndEvents.unit.test.ts src/tests/projectRepository.unit.test.ts src/tests/reimbursement.unit.test.ts`): **Passed** (40/40 tests across 11 suites passing).

---

## 14. Phase 12 – Notifications and Reminders

### Existing Functionality Reused
- Reused `Notification.model.ts`, `notification.service.ts`, `socket.ts`, `scheduler.service.ts`, and the `Notifications & Reminders` (`/notifications`) menu item in `menuRegistry`.

### New Functionality Implemented
- **Permissions & Notification Types**: Added `reminder.read`, `reminder.create`, and `reminder.manage` in `backend/src/config/permissions.ts` (granted to `super_admin`; deny-by-default for other roles) and extended `NOTIFICATION_TYPES` in `Notification.model.ts` with `reminder`, `ticket_update`, `meeting_reminder`, `reimbursement_update`, and `timesheet_reminder`.
- **Models & Validators**: Created `Reminder.model.ts` (`reminders` collection with `remindAt`, `recurrence`, `entityType`, `entityId`, `actionUrl`, `status`, `snoozedUntil`, `sentCount`) and `NotificationPreference.model.ts` (`notification_preferences` collection with `inAppEnabled`, `soundEnabled`, `emailDigestEnabled`, `mutedTypes`, `quietHoursStart`/`quietHoursEnd`, `checkoutReminderEnabled`, `meetingReminderMinutes`), plus `reminder.validator.ts`.
- **Service, Scheduler & Routes**: Created `reminder.service.ts` (`computeNextRecurrenceDate`, `isInQuietHours`, `processDueReminders`, snooze/cancel, and preferences CRUD), wired `reminderService.processDueReminders(now)` into `scheduler.service.ts`, and mounted `/api/v1/reminders` (`GET/POST /`, `POST /:id/snooze`, `POST /:id/cancel`, `GET/PUT /preferences`).
- **Frontend**: Created `reminderService.ts`, added `snoozed` and `sent` tones to `StatusChip.tsx`, added `reminder: 'Reminders & Notifications'` to `RolesPage.tsx`, and enhanced `NotificationsPage.tsx` with **Notifications**, **My Reminders** (schedule, snooze +15m/+1h, cancel), and **Preferences** (channels, quiet hours, meeting lead time, muted types) tabs.

### Files Changed
- `backend/src/config/permissions.ts`
- `backend/src/models/Notification.model.ts`
- `backend/src/models/Reminder.model.ts`
- `backend/src/models/NotificationPreference.model.ts`
- `backend/src/models/index.ts`
- `backend/src/validators/reminder.validator.ts`
- `backend/src/services/reminder.service.ts`
- `backend/src/services/scheduler.service.ts`
- `backend/src/controllers/reminder.controller.ts`
- `backend/src/routes/reminder.routes.ts`
- `backend/src/routes/index.ts`
- `backend/src/tests/reminder.unit.test.ts`
- `frontend/src/components/common/StatusChip.tsx`
- `frontend/src/services/reminderService.ts`
- `frontend/src/pages/notifications/NotificationsPage.tsx`
- `frontend/src/pages/admin/RolesPage.tsx`

### Verification Results
- `backend` build (`npm --prefix backend run build` / `tsc`): **Passed** (exit code 0).
- `frontend` build (`npm --prefix frontend run build` / `tsc -b && vite build`): **Passed** (exit code 0).
- `backend` unit tests (`npm --prefix backend test -- --runInBand src/tests/menuRegistry.unit.test.ts src/tests/client.unit.test.ts src/tests/projectMaster.unit.test.ts src/tests/projectAssignment.unit.test.ts src/tests/timeTracking.unit.test.ts src/tests/timesheet.unit.test.ts src/tests/ticket.unit.test.ts src/tests/hrEnhancements.unit.test.ts src/tests/meetingAndEvents.unit.test.ts src/tests/projectRepository.unit.test.ts src/tests/reimbursement.unit.test.ts src/tests/reminder.unit.test.ts`): **Passed** (44/44 tests across 12 suites passing).

---

## 15. Phase 13 – Progressive Web Application (PWA)

### New Functionality Implemented
- **Web App Manifest & Icons**: Created `frontend/public/manifest.webmanifest` (`name`, `short_name: "WorkSphere"`, `start_url: "/"`, `display: "standalone"`, `theme_color: "#1e40af"`), SVG app icons (`icon-192.svg`, `icon-512.svg`), and `frontend/public/offline.html`. Updated `frontend/index.html` with manifest link, theme-color, and Apple mobile web app meta tags.
- **Service Worker & Registration**: Implemented `frontend/public/sw.js` with app shell pre-caching, network-first navigation with `/offline.html` fallback, cache-first static asset handling, `SKIP_WAITING` update support, and strict network-only bypass for `/api/` and `/socket.io/` requests so authenticated API responses and CSRF flows are never cached.
- **PWA Hook & Layout Integration**: Created `frontend/src/utils/pwa.ts` (`registerServiceWorker`, `subscribeSwUpdates`, `applyServiceWorkerUpdate`) and `frontend/src/hooks/usePwa.ts` (`canInstall`, `promptInstall`, `isOnline`, `updateAvailable`, `applyUpdate`). Registered the Service Worker in `main.tsx` and integrated the `Offline` chip, `Install App` button, and reload-on-update banner in `MainLayout.tsx`.

### Files Changed
- `frontend/public/manifest.webmanifest`
- `frontend/public/icons/icon-192.svg`
- `frontend/public/icons/icon-512.svg`
- `frontend/public/offline.html`
- `frontend/public/sw.js`
- `frontend/index.html`
- `frontend/src/utils/pwa.ts`
- `frontend/src/hooks/usePwa.ts`
- `frontend/src/main.tsx`
- `frontend/src/layouts/MainLayout.tsx`
- `backend/src/tests/pwa.unit.test.ts`

### Verification Results
- `frontend` build (`npm --prefix frontend run build` / `tsc -b && vite build`): **Passed** (exit code 0).
- `backend` unit tests (`npm --prefix backend test -- --runInBand src/tests/pwa.unit.test.ts src/tests/menuRegistry.unit.test.ts src/tests/reminder.unit.test.ts`): **Passed** (10/10 tests across 3 suites passing).

---

## 16. Phase 14 – Client Portal

### Existing Functionality Reused
- Reused `Client.model.ts`, `Project.model.ts`, `ProjectMilestone.model.ts` (`clientVisible` flag), `ProjectDocument.model.ts` (`clientVisible` flag + S3 presigned download URLs), and `Ticket.model.ts` + `ticketService` (`isInternal` comment isolation).

### New Functionality Implemented
- **Permissions, Role & Menu Registry**: Added `client_portal.view`, `client_portal.tickets`, `client_portal.documents`, and `client_portal.manage` in `backend/src/config/permissions.ts`, added the `Client` system role (`slug: 'client'`) scoped strictly to `client_portal.*` permissions and `['client_portal', 'notifications']` menus, and registered `client_portal` (`Client Portal`, `/client-portal`) under `Organization` in both backend and frontend `menuRegistry` (26 active items across 8 categories).
- **User Model & Validators**: Added `clientId` reference on `User.model.ts` and `AuthenticatedUser`, and created `clientPortal.validator.ts`.
- **Service, Controller & Routes**: Implemented `clientPortal.service.ts` (`resolvePortalClientScope` enforcing strict cross-client isolation, `sanitizeClientTicket` stripping `isInternal` staff notes, overview with client-visible milestones, shared document listing & download URLs, client ticket creation & public comments, and admin `provisionClientUser`), `clientPortal.controller.ts`, and `clientPortal.routes.ts` mounted at `/api/v1/client-portal`.
- **Frontend**: Created `clientPortalService.ts` and `ClientPortalPage.tsx` with KPI cards, **Projects & Milestones**, **Shared Documents**, and **Support Tickets** tabs, Raise Ticket dialog, Ticket Detail & Public Comments dialog, Admin client preview selector, and Grant Portal Access dialog. Wired `/client-portal` in `App.tsx` behind `PermissionRoute`.

### Files Changed
- `backend/src/config/permissions.ts`
- `backend/src/config/menuRegistry.ts`
- `backend/src/models/User.model.ts`
- `backend/src/types/auth.types.ts`
- `backend/src/validators/clientPortal.validator.ts`
- `backend/src/services/clientPortal.service.ts`
- `backend/src/controllers/clientPortal.controller.ts`
- `backend/src/routes/clientPortal.routes.ts`
- `backend/src/routes/index.ts`
- `backend/src/tests/clientPortal.unit.test.ts`
- `backend/src/tests/menuRegistry.test.ts`
- `backend/src/tests/menuRegistry.unit.test.ts`
- `frontend/src/config/menuRegistry.tsx`
- `frontend/src/services/clientPortalService.ts`
- `frontend/src/pages/clients/ClientPortalPage.tsx`
- `frontend/src/pages/admin/RolesPage.tsx`
- `frontend/src/App.tsx`

### Verification Results
- `backend` build (`npm --prefix backend run build` / `tsc`): **Passed** (exit code 0).
- `frontend` build (`npm --prefix frontend run build` / `tsc -b && vite build`): **Passed** (exit code 0).
- `backend` unit tests (`npm --prefix backend test -- --runInBand src/tests/menuRegistry.unit.test.ts src/tests/client.unit.test.ts src/tests/projectMaster.unit.test.ts src/tests/projectAssignment.unit.test.ts src/tests/timeTracking.unit.test.ts src/tests/timesheet.unit.test.ts src/tests/ticket.unit.test.ts src/tests/hrEnhancements.unit.test.ts src/tests/meetingAndEvents.unit.test.ts src/tests/projectRepository.unit.test.ts src/tests/reimbursement.unit.test.ts src/tests/reminder.unit.test.ts src/tests/pwa.unit.test.ts src/tests/clientPortal.unit.test.ts`): **Passed** (50/50 tests across 14 suites passing).

---

## 17. Phase 15 – Dashboards and Analytics

### Existing Functionality Reused
- Extended `report.validator.ts`, `report.service.ts`, `report.controller.ts`, `report.routes.ts`, `reportService.ts`, and `AnalyticsPage.tsx` without duplicating report endpoints or breaking existing Overview & CSV Export functionality.

### New Functionality Implemented
- **Enterprise Analytics API & CSV Exports**: Extended `report.validator.ts` (`exportReportQuerySchema`) and `report.service.ts` with `computeUtilizationPct`, `computeSlaComplianceRate`, `getEnterpriseAnalytics` (aggregating `TimeEntry`, `Timesheet`, `ProjectAssignment`, `Ticket` SLA compliance, `Reimbursement`, `Client`, `Meeting`, and `ProjectDocument`), and CSV exports for `time_entries`, `tickets`, and `reimbursements`. Exposed `GET /api/v1/reports/enterprise` in `report.routes.ts` behind `reports.read`.
- **Frontend Multi-Module Analytics**: Extended `reportService.ts` (`EnterpriseAnalytics`, `getEnterpriseAnalytics`) and enhanced `AnalyticsPage.tsx` with 4 tabs sharing the Year/Month/DateRange filter bar: **Overview**, **Time & Resources** (total/billable hours, billable ratio, active allocations, Hours by Project chart, Timesheet Summary table, `time_entries` CSV), **Ticketing & SLA** (total/open/breached tickets, SLA compliance rate, status & priority charts, `tickets` CSV), and **Finance & Clients** (active/onboarding clients, shared client docs, meetings logged, Reimbursements by Category chart, Claim Status table, `reimbursements` CSV).

### Files Changed
- `backend/src/validators/report.validator.ts`
- `backend/src/services/report.service.ts`
- `backend/src/controllers/report.controller.ts`
- `backend/src/routes/report.routes.ts`
- `backend/src/tests/analytics.unit.test.ts`
- `frontend/src/services/reportService.ts`
- `frontend/src/pages/analytics/AnalyticsPage.tsx`

### Verification Results
- `backend` build (`npm --prefix backend run build` / `tsc`): **Passed** (exit code 0).
- `frontend` build (`npm --prefix frontend run build` / `tsc -b && vite build`): **Passed** (exit code 0).
- `backend` unit tests (`npm --prefix backend test -- --runInBand src/tests/menuRegistry.unit.test.ts src/tests/client.unit.test.ts src/tests/projectMaster.unit.test.ts src/tests/projectAssignment.unit.test.ts src/tests/timeTracking.unit.test.ts src/tests/timesheet.unit.test.ts src/tests/ticket.unit.test.ts src/tests/hrEnhancements.unit.test.ts src/tests/meetingAndEvents.unit.test.ts src/tests/projectRepository.unit.test.ts src/tests/reimbursement.unit.test.ts src/tests/reminder.unit.test.ts src/tests/pwa.unit.test.ts src/tests/clientPortal.unit.test.ts src/tests/analytics.unit.test.ts`): **Passed** (53/53 tests across 15 suites passing).

---

## 18. Phase 16 – Final Integration and Security

### Security & Integration Audit Summary
- **HTTP Security & Middleware (`backend/src/app.ts`)**: Verified `helmet()`, `cors({ origin, credentials: true })`, `compression()`, `cookieParser()`, `express.json({ limit: '10mb' })`, `sanitizeInput`, `apiRateLimiter` on `/api/v1`, `notFoundHandler`, and `errorHandler`.
- **Cross-Module Menu & Route Parity**: Verified all 26 active menu items across 8 categories in `backend/src/config/menuRegistry.ts` match `frontend/src/config/menuRegistry.tsx`, are wired to matching `<Route>` definitions in `frontend/src/App.tsx`, and all `super_admin` `menuKeys` are valid.
- **Role Isolation & Endpoint Auth Sweep**: Verified `Client` role (`slug: 'client'`) is strictly isolated from internal HR, Finance, and Admin permissions, and all 14 enterprise API modules reject unauthenticated requests with `401` and include `x-content-type-options: nosniff`.

### Files Changed
- `backend/src/tests/securityAndIntegration.unit.test.ts`

### Final Verification Results
- `backend` build (`npm --prefix backend run build` / `tsc`): **Passed** (exit code 0).
- `frontend` build (`npm --prefix frontend run build` / `tsc -b && vite build`): **Passed** (exit code 0).
- `backend` unit tests (`npm --prefix backend test -- --runInBand` across all 16 unit test suites): **Passed** (56/56 tests across 16 suites passing).

> **All 16 Phases of the WorkSphere Enterprise Expansion are complete and verified.**

---

## 19. Authentication Hardening – Invite-Based Onboarding

### Existing Authentication Functionality Preserved
- Preserved JWT access + refresh token rotation (`refreshTokenRepository`, token family reuse detection), HttpOnly cookies + CSRF (`ws_csrf_token`), `authenticate` & `verifyCsrf` middlewares, `requirePermissions`/`requireAnyPermission`, `emailService` (Nodemailer), `BullMQ` (`queues.ts`, `workers.ts`, `dispatcher.ts`), and `ForgotPasswordPage` / `ResetPasswordPage`.

### Public Registration Removed / Disabled
- **Frontend**: Removed `RegisterPage.tsx`, removed the Sign Up / Create Account link from `LoginPage.tsx`, redirected `/register` to `/login` in `App.tsx`, and removed `register`, `registerUser`, and `RegisterInput` from `authService.ts`, `AuthContext.tsx`, `authSlice.ts`, and `auth.types.ts`.
- **Backend**: Disabled `POST /api/v1/auth/register` in `auth.routes.ts` & `auth.controller.ts` (returns HTTP `403` `Public registration is disabled. WorkSphere is invitation-only.`) and disabled `authService.register()`.

### Super Admin Seed Implementation
- Added `backend/src/scripts/seedAdmin.ts` and `"seed:admin": "tsx src/scripts/seedAdmin.ts"` in `backend/package.json`.
- Reads `SUPER_ADMIN_EMAIL` / `ADMIN_EMAIL` and `SUPER_ADMIN_PASSWORD` / `ADMIN_PASSWORD` from environment variables, hashes with bcrypt (`12` rounds), checks whether a `super_admin` user or matching email already exists before creating (idempotent, never overwrites or logs secrets), and assigns the `super_admin` role with `status: 'active'`.

### Employee & Client Invitation Flows + Password Reset
- **Employee Invitations**: Updated `account.service.ts` & `employee.service.ts` so newly created employees receive `status: 'invited'`, `isActive: false`, and a single-use SHA-256 hashed invitation token (`48h` default, `24–72h` clamped). Added `invitation.service.ts`, `invitation.controller.ts`, `invitation.validator.ts`, and `invitation.routes.ts` (`/api/v1/invitations/employee`, `/client`, `/:userId/resend`, `/:userId/revoke`, `/validate`, `/accept`).
- **Client Invitations**: Updated `clientPortal.service.ts` (`provisionClientUser`) to delegate to `invitationService.createClientInvite(...)` (strictly locked to the `client` role and target `clientId`; never internal roles).
- **Accept Invite Page**: Created `frontend/src/pages/auth/AcceptInvitePage.tsx` at `/accept-invite?token=...`, `invitationService.ts`, and updated `EmployeesPage.tsx` (Account/Invite status column + `Send/Resend Invite` & `Revoke`), `StatusChip.tsx` (`invited`, `expired`, `disabled`), and `ClientPortalPage.tsx` (invite-only dialog).
- **BullMQ Email & Password Reset**: Added `QUEUE_NAMES.EMAIL` (`ws-email`), `enqueueEmailJob`, `emailWorker`, and `dispatchEmailJob`. Updated `authService.forgotPassword` to send single-use reset links via `dispatchEmailJob` without returning raw reset tokens in API responses.

### MongoDB Model, Migration & RBAC/Deactivation Security
- **User Model**: Extended `User.model.ts` with `status: 'invited' | 'active' | 'disabled'`, `inviteTokenHash` (`select: false`), `inviteExpiresAt` (`select: false`), `inviteUsedAt`, `invitedByUserId`, `disabledAt`, `disabledByUserId`, and `disabledReason`. Updated `user.repository.ts` to project out invite token hashes.
- **Migration**: Created `backend/src/scripts/migrateInviteStatus.ts` (`npm --prefix backend run db:migrate:invites`) with `reconcileUserRecords` to backfill `status` safely and report duplicate emails, unlinked internal users, and invalid role associations without deleting records or assigning default roles.
- **RBAC & Deactivation**: Updated `auth.service.ts` and `auth.middleware.ts` so only `status === 'active' && isActive === true` users can log in, refresh tokens, or access protected endpoints. Updated `employeeService.deactivateEmployee` to disable the linked `User` and call `refreshTokenRepository.revokeAllForUser(...)` while preserving all HR/audit history.

### Verification Results & Remaining Notes
- `backend` build (`npm --prefix backend run build` / `tsc`): **Passed** (exit code 0).
- `frontend` build (`npm --prefix frontend run build` / `tsc -b && vite build`): **Passed** (exit code 0).
- `backend` unit tests (all **17** unit test suites including `inviteOnboarding.unit.test.ts` covering all 16 required security/onboarding cases): **Passed (66/66 tests across 17 suites)**.
- **Note**: Live MongoDB Atlas (`db:seed`, `seed:admin`, `db:migrate:invites`), Redis/BullMQ, and SMTP execution were not run in the offline sandbox and should be executed against your target environment with `MONGODB_URI`, `SUPER_ADMIN_EMAIL`, `SUPER_ADMIN_PASSWORD`, `REDIS_URL`, and `SMTP_*` configured.











---

## Enterprise Intelligence Dashboard (Director, HR, PM, Team Leader & Employee)

### Modules & Data Sources Inspected
- **Inspected Models**: `Employee`, `Department`, `Project`, `ProjectAssignment`, `ProjectMilestone`, `Task`, `Attendance`, `LeaveRequest`, `EmployeeLeaveBalance`, `Holiday`, `TimeEntry`, `Timesheet`, `ActiveTimer`, `Ticket`, `Meeting`, `OrganizationalEvent`, `Reimbursement`, `Reminder`, `Notification`, and `AuditLog`.
- **Reused Services**: `projectProgress.service.ts` (`Project.progress` = `Completed Eligible Tasks / Total Eligible Tasks * 100`, excluding cancelled tasks and excluding `in_review`/overdue non-completed tasks), `celebrations.service.ts` (upcoming birthdays & work anniversaries), `orgTime.ts` (`getOrgDateKey`, `getOrgTimeParts`), and `cache.service.ts`.

### Metrics, Formulas & Missing Data Dependencies
- **Employee Strength**: Total, active (`active`), on-leave (`on_leave`), inactive (`inactive + terminated`), joiners (`joiningDate` in range), exits (`inactive`/`terminated` with `updatedAt` in range). **Waterfall reconciliation**: `Opening = Closing - Joiners + Exits`, `Opening + Joiners - Exits = Closing`.
  - *Missing dependency*: `Employee` does not store a dedicated `exitDate` field, so `updatedAt` on `inactive`/`terminated` records is used as the exit timestamp proxy.
- **Attendance Percentage**: `(present + late + half_day * 0.5) / eligible_records * 100`. Holidays and approved leave are excluded from absences.
- **Resource Utilization**: `Actual Tracked Hours / Available Capacity Hours * 100`, where `Available Capacity = activeEmployees * workingDaysInRange * 8` (excluding weekends and active `Holiday` records). Allocated hours (`ProjectAssignment.estimatedWorkingHours`), billable hours, and non-billable hours are tracked separately.
- **Project Effort Variance**: Shows `Project.estimatedHours` vs `TimeEntry` actual tracked hours (`durationMinutes / 60`).
  - *Missing dependency*: `Project` does not store historical scope-change adjustment logs, so Estimated vs Actual grouped bars are shown instead of a fabricated scope-variance waterfall.
- **Task Performance**: `todo`, `in_progress`, `in_review`, `completed`, and `overdue` (`status !== 'completed' && dueDate < now`). `TaskStatus` does not include a `'blocked'` enum value (`blockedTasks = 0`).
- **Pending Approvals**: Aggregated across `LeaveRequest` (`pending`), `Timesheet` (`submitted` / `resubmitted`), `Reimbursement` (`submitted` / `under_review`), and `TimeEntry` (`approvalStatus: 'pending'`).

### Role-Based APIs & RBAC
- `GET /api/v1/dashboard` (auto-resolves authorized role view or accepts `?view=...` if permitted)
- `GET /api/v1/dashboard/director`
- `GET /api/v1/dashboard/hr`
- `GET /api/v1/dashboard/project-manager`
- `GET /api/v1/dashboard/team-leader`
- `GET /api/v1/dashboard/employee`
- **Security**: `resolveDashboardView` enforces strict RBAC, prevents employees from accessing organization-wide management views (`403`), and blocks `client` portal users (`403`) from all internal dashboards. Cache keys are scoped by `view`, user/org scope, and active filter parameters.

### Charts & Frontend Features Implemented
- **Director & HR Intelligence Views**: [DirectorDashboardView.tsx](frontend/src/components/dashboard/DirectorDashboardView.tsx), [HrDashboardView.tsx](frontend/src/components/dashboard/HrDashboardView.tsx), [HeadcountWaterfallChart.tsx](frontend/src/components/dashboard/HeadcountWaterfallChart.tsx), [WeekdayAttendanceHeatmap.tsx](frontend/src/components/dashboard/WeekdayAttendanceHeatmap.tsx), [DashboardAlertsPanel.tsx](frontend/src/components/dashboard/DashboardAlertsPanel.tsx), [KpiMetricCard.tsx](frontend/src/components/dashboard/KpiMetricCard.tsx).
- **PM, Team Leader & Employee Views**: [RoleSecondaryViews.tsx](frontend/src/components/dashboard/RoleSecondaryViews.tsx).
- **Global Filters, Drill-Downs & Exports**: [DashboardPage.tsx](frontend/src/pages/DashboardPage.tsx) supports Date Range (`Today`, `This Week`, `This Month`, `Previous Month`, `This Quarter`, `This Year`, `Custom`), Department, Project, Project Manager filters, Clear Filters, multi-role view switching for authorized leaders, click-through navigation on KPIs/charts/alerts, CSV export (including reporting period & filters), and print-friendly layout.

### Verification
- `backend/src/tests/dashboard.unit.test.ts` covers RBAC view resolution, client blocking, employee isolation, reporting date-range & holiday working-day calculations, Zod filter validation, and unauthenticated `401` checks.

---

## Separate Role-Based Dashboard Pages, Centralized Permissions & Complete Drill-Down Navigation

### 1. Separate Dashboard Pages & Sidebar Menu Registry
- Removed tab/chip-based dashboard switching in [DashboardPage.tsx](frontend/src/pages/DashboardPage.tsx) and introduced dedicated role pages (`ManagementDashboardPage`, `HrDashboardPage`, `ProjectManagerDashboardPage`, `TeamLeaderDashboardPage`, `EmployeeDashboardPage`) plus `DashboardLandingRedirect` on `/`.
- Registered 5 independent Overview items in [backend/src/config/menuRegistry.ts](backend/src/config/menuRegistry.ts) and [frontend/src/config/menuRegistry.tsx](frontend/src/config/menuRegistry.tsx) (keeping `'dashboard'` in `LEGACY_MENU_KEYS` for backward compatibility):
  - `dashboard_management` (`/dashboard/management` -> `dashboard.management.view`)
  - `dashboard_hr` (`/dashboard/hr` -> `dashboard.hr.view`)
  - `dashboard_project_manager` (`/dashboard/project-manager` -> `dashboard.project_manager.view`)
  - `dashboard_team_leader` (`/dashboard/team-leader` -> `dashboard.team_leader.view`)
  - `dashboard_employee` (`/dashboard/employee` -> `dashboard.employee.view`)

### 2. Centralized Roles & Permissions (Default-Deny)
- Added all 5 `dashboard.*.view` permission keys to `PERMISSIONS` and `ADVANCED_PERMISSION_DEFINITIONS` in [backend/src/config/permissions.ts](backend/src/config/permissions.ts).
- Preserved existing role assignments (new dashboard permissions default to denied for non-Super-Admin roles until configured by Super Admin in Roles & Permissions).
- Protected every backend dashboard route in [backend/src/routes/dashboard.routes.ts](backend/src/routes/dashboard.routes.ts) with `requirePermissions(...)` and every frontend route in [frontend/src/App.tsx](frontend/src/App.tsx) with `<PermissionRoute />`.

### 3. Complete Drill-Down Navigation & Destination Filter Sync
- Added [dashboardDrilldown.ts](frontend/src/utils/dashboardDrilldown.ts) and wired click-through URL query navigation on KPI cards, Pie/Donut segments, Bar/Stacked Bar segments, Line/Area points, Waterfall joiners/exits bars, Heatmap cells, Overdue ranking bars, and Pending Approval rows across [DirectorDashboardView.tsx](frontend/src/components/dashboard/DirectorDashboardView.tsx), [HrDashboardView.tsx](frontend/src/components/dashboard/HrDashboardView.tsx), and [RoleSecondaryViews.tsx](frontend/src/components/dashboard/RoleSecondaryViews.tsx).
- Extended backend list APIs for `attendance` (`status: 'missing_checkout'`, `departmentId`) and `projects` (`delayed: 'true'`).
- Integrated `useSearchParams` URL filter initialization and synchronization into [EmployeesPage.tsx](frontend/src/pages/employees/EmployeesPage.tsx), [ProjectsPage.tsx](frontend/src/pages/projects/ProjectsPage.tsx), [TasksPage.tsx](frontend/src/pages/tasks/TasksPage.tsx), [AttendanceLeavePage.tsx](frontend/src/pages/attendance/AttendanceLeavePage.tsx), [TimesheetsPage.tsx](frontend/src/pages/time/TimesheetsPage.tsx), [TicketsPage.tsx](frontend/src/pages/tickets/TicketsPage.tsx), and [ReimbursementsPage.tsx](frontend/src/pages/finance/ReimbursementsPage.tsx).

---

## Interconnected Enterprise Test Data Seed & Cleanup

- Added idempotent seed script [seedTestData.ts](backend/src/scripts/seedTestData.ts) (`npm --prefix backend run seed:test-data`) and scoped cleanup script [cleanupTestData.ts](backend/src/scripts/cleanupTestData.ts) (`npm --prefix backend run cleanup:test-data`).
- Enforces non-production guard (`NODE_ENV !== 'production'`), preserves existing Super Admin and user passwords, and seeds interconnected records across all WorkSphere modules anchored on the 5 employees (`IV-1200`–`IV-1204`), 5 departments, 4 clients, 4 projects, 14 tasks, 4 tickets, time entries, active timer, timesheets, attendance, leave requests/balances/transactions, holidays, chat, meetings, repository documents, reimbursements, EOD reports, events, notifications, reminders, and audit logs.
- Created [WORKSPHERE_TEST_DATA_CATALOG.md](WORKSPHERE_TEST_DATA_CATALOG.md) and unit tests in [seedTestData.unit.test.ts](backend/src/tests/seedTestData.unit.test.ts).
