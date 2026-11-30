# Sidebar Menu Categorization & Dynamic Role-Based Menu Permissions — Progress

## 1. Existing Architecture Discovered
- **Role Storage (`backend/src/models/Role.model.ts`)**: `Role` stores `permissions: Types.ObjectId[]` (referencing `Permission` documents) and `menuKeys: string[]` (array of menu identifiers).
- **Menu & Permission Enforcement**:
  - Backend: `requirePermissions` and `requireAnyPermission` in `backend/src/middlewares/rbac.middleware.ts` enforce granular API permissions on every route.
  - Frontend: `usePermission()` (`frontend/src/hooks/usePermission.ts`) checks `hasMenuKey`, `hasPermission`, and `hasAnyPermission`, while `PermissionRoute` protects direct URL navigation.
- **Previous Gap**: `MainLayout.tsx` had a flat `navItems` array and `RolesPage.tsx` had a separate hardcoded `MENU_KEY_OPTIONS` array, causing newly added modules to be missing from Roles & Permissions until manually duplicated.

## 2. Menu Hierarchy Implemented
1. **Overview** (`overview`): Dashboard (`/`)
2. **Organization Management** (`organization`): Employees (`/employees`), Departments (`/departments`)
3. **Project & Task Management** (`project_task`): Projects (`/projects`), Tasks (`/tasks`)
4. **HR & Attendance Management** (`hr_attendance`): Attendance & Leave (`/attendance`), Attendance Master (`/attendance-master`), HR & Attendance Configuration (`/hr-config`)
5. **Communication** (`communication`): Team Chat (`/chat`)
6. **Reports & Analytics** (`reports_analytics`): EOD Reports (`/eod-reports`), Analytics (`/analytics`)
7. **Administration & Security** (`admin_security`): Roles & Permissions (`/roles`), Audit Logs (`/audit-logs`)

## 3. Central Registry Design
- **Backend (`backend/src/config/menuRegistry.ts`)** & **API (`GET /api/v1/meta/menus`)**: Single backend definition of `MENU_CATEGORIES` and `MENU_ITEMS` with `validateMenuRegistry()` startup checks for duplicate IDs, duplicate routes, and invalid category references.
- **Frontend (`frontend/src/config/menuRegistry.tsx`)**: Single frontend source of truth consumed by both `MainLayout.tsx` (categorized collapsible sidebar) and `RolesPage.tsx` (categorized Side Menu Access editor), with dev-time validation checks.
- **Developer Convention**: Adding any new module requires registering it once in `menuRegistry` (frontend + backend) with its `id`, `label`, `groupId`, `route`, `iconKey`, `order`, `active`, and `permission`/`anyPermissions`. It automatically appears in both the sidebar and Roles & Permissions without modifying either UI component.

## 4. Database & Backward Compatibility
- All existing `menuKeys` (`dashboard`, `employees`, `departments`, `projects`, `tasks`, `attendance`, `attendance_master`, `hr_config`, `chat`, `eod`, `analytics`, `roles`, `audit`) were preserved identically so existing MongoDB `Role` documents and user sessions continue working without data loss or reset.

## 5. Sidebar & Roles UI Improvements
- **`MainLayout.tsx`**: Collapsible categories with `Collapse` animation, persisted state in `localStorage`, automatic parent expansion for active routes, hidden empty categories, and scrollable drawer.
- **`RolesPage.tsx`**: Categorized Side Menu Access with dynamic `Side Menu Access (X / Y enabled)` counter, global `Allow All Menus` / `Remove All Menus`, category-level tri-state checkbox (checked / indeterminate / unchecked), category `Allow All` / `Remove All`, and collapsible permission sections.

## 6. Tests & Verification
- Added `backend/src/tests/menuRegistry.test.ts` verifying registry integrity, `GET /api/v1/meta/menus`, and RBAC enforcement.
- Verified `backend` build (`tsc`), `frontend` build (`tsc -b && vite build`), and `menuRegistry.test.ts`.
