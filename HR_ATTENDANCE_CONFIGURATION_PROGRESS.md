# HR & Attendance Configuration, Leave Policy, Holiday Calendar & Attendance Master — Progress

## PHASE 1: Codebase Audit — Completed
- Audited `LeaveType.model.ts`, `EmployeeLeaveBalance.model.ts`, `LeaveBalanceTransaction.model.ts`, `LeaveRequest.model.ts`, `Attendance.model.ts`, `Eod.model.ts` (`AppSetting`), `leave.service.ts`, `attendance.service.ts`, `settings.service.ts`, `scheduler.service.ts`, `permissions.ts`, `MainLayout.tsx`, `App.tsx`, and `RolesPage.tsx`.
- Confirmed `EmployeeLeaveBalance` and `LeaveBalanceTransaction` already use `idempotencyKey` and `version` for atomic, idempotent balance tracking.
- Confirmed `AppSetting` (`settings.service.ts`) and `SchedulerService` (`scheduler.service.ts`) are in place for configurable settings and background automation.

---

## PHASE 2: HR & Attendance Configuration Menu & RBAC — Completed
- Added 8 permissions in `backend/src/config/permissions.ts` (`hr.config.read`, `hr.config.manage`, `leave.policy.manage`, `leave.accrual.manage`, `holiday.manage`, `attendance.policy.manage`, `attendance.master.read`, `attendance.master.export`) and granted them to `super_admin`, `director`, and `managing_director`.
- Added `hr_config` and `attendance_master` menu keys to `MainLayout.tsx`, `App.tsx`, and `RolesPage.tsx`.

## PHASE 3: Leave Policy Configuration — Completed
- Extended `LeaveType.model.ts` with `accrualMethod`, `monthlyAllocation`, `maxAccumulation`, `carryForwardEnabled`, `minDuration`, `maxConsecutiveDays`, `halfDayAllowed`, `applicableCategories`, `effectiveStartDate`, `effectiveEndDate`.
- Added `GET/POST/PATCH /api/v1/hr-config/leave-policies` and `POST /api/v1/hr-config/leave-policies/preview`.

## PHASE 4 & 5: Monthly Leave Allocation, Accrual Automation & Balances — Completed
- Extended `EmployeeLeaveBalance.model.ts` (`openingDays`, `monthlyCreditedDays`) and `LeaveBalanceTransaction.model.ts` (`monthly_credit`, `annual_credit`, `expiry`).
- Created `backend/src/services/leaveAccrual.service.ts` with idempotent `runAccrual` (`idempotencyKey`) and integrated it into `SchedulerService`.

## PHASE 6: Yearly Holiday Calendar — Completed
- Created `backend/src/models/Holiday.model.ts` and `hrConfigService` CRUD + bulk import endpoints.

## PHASE 7 & 8: Working Days, Weekly Off & Attendance Configuration — Completed
- Extended `settings.service.ts` with `officialCheckInTime`, `officialCheckOutTime`, `gracePeriodMinutes`, `halfDayThresholdMinutes`, `minWorkingHours`, `overtimeThresholdMinutes`, `breakDurationMinutes`, `workingDaysSchedule`, and `leaveYearSettings`.
- Updated `attendance.service.ts` to read configured check-in time, grace period, and half-day threshold dynamically.

## PHASE 9 & 10: Monthly Attendance Master & Daily Details — Completed
- Created `backend/src/services/attendanceMaster.service.ts` and `frontend/src/pages/attendance/AttendanceMasterPage.tsx` with month/year navigation, equal-height filters, employee summary table, daily breakdown dialog, and CSV export.

## PHASE 11: Employee Profile & Dashboard Integration — Completed
- Integrated `EmployeeLeaveSection` and `AttendanceSummary` in `EmployeeDetailsDialog.tsx` and added `GET /api/v1/hr-config/employees/:employeeId/profile-summary`.

## PHASE 12: Configuration Audit History — Completed
- Created `backend/src/models/ConfigurationAuditLog.model.ts` and wired audit logging across all policy, holiday, working days, leave year, and accrual changes.

## PHASE 13: Integration Tests, Builds & Verification — Completed
- Added `backend/src/tests/hrConfigAndAttendanceMaster.test.ts` (3/3 passing).
- Verified `backend` build (`tsc`) and `frontend` build (`tsc -b && vite build`).
