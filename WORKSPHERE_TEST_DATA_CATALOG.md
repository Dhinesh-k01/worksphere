# WorkSphere Enterprise Test Data Catalog

Seed Marker: `ws-enterprise-test-seed-v1`  
Seed Command: `npm --prefix backend run seed:test-data`  
Cleanup Command: `npm --prefix backend run cleanup:test-data`

> **Safety**: Both `seed:test-data` and `cleanup:test-data` refuse to execute when `NODE_ENV === 'production'`. Existing Super Admin credentials, unrelated user accounts, and existing passwords are never overwritten.

---

## 1. Departments (`Department`)
| Code | Department Name | Department Head |
|---|---|---|
| `EXEC` | Executive / Management | Vignesh (`IV-1200`) |
| `ENG` | Engineering | Velmurugan S (`IV-1204`) |
| `QA` | Quality Assurance | Daniel Thomas (`IV-1203`) |
| `PM` | Product Management | Sathish Kumar (`IV-1202`) |
| `HR` | Human Resources | — |

## 2. Primary Internal Employees & Users (`Employee`, `User`)
| Employee ID | Name | Email | Department | Designation | Reporting Manager | Role Slug |
|---|---|---|---|---|---|---|
| `IV-1200` | Vignesh | `vignesh@imaginetventures.com` | Executive / Management | Managing Director | — | `managing_director` |
| `IV-1202` | Sathish Kumar | `sathish@imaginetventures.com` | Product Management | Manager | Vignesh (`IV-1200`) | `project_manager` |
| `IV-1204` | Velmurugan S | `velmurugan@imaginetventures.com` | Engineering | Team Leader | Sathish Kumar (`IV-1202`) | `team_leader` |
| `IV-1201` | Dhinesh Kumar | `dhinesh@imaginetventures.com` | Engineering | Full-Stack Developer | Velmurugan S (`IV-1204`) | `employee` |
| `IV-1203` | Daniel Thomas | `daniel@imaginetventures.com` | Quality Assurance | Senior Tester | Velmurugan S (`IV-1204`) | `employee` |

*Note*: `IV-1201` and `IV-1203` have upcoming birthdays, and `IV-1201` has an upcoming work anniversary for Celebrations testing.

## 3. Client Master & Client Portal Contacts (`Client`, `User`)
| Client ID | Company Name | Type | Status | Portal Contact Email | Portal Account Status |
|---|---|---|---|---|---|
| `CL-TEST-001` | Acme Manufacturing Ltd | `enterprise` | `active` | `anita.sharma@acme-test.example` | `active` |
| `CL-TEST-002` | NovaTech FinServe Pvt Ltd | `mid_market` | `active` | `rahul.verma@novatech-test.example` | `active` |
| `CL-TEST-003` | Meridian Health Systems | `enterprise` | `onboarding` | `priya.nair@meridian-test.example` | `invited` (hashed invite token) |
| `CL-TEST-004` | Horizon Retail Group | `smb` | `inactive` | `karan.mehta@horizon-test.example` | `disabled` |

## 4. Projects & Milestones (`Project`, `ProjectMilestone`)
- **`PRJ-HRMS`** (`Enterprise HRMS Implementation`, Client: `CL-TEST-001`, Status: `active`, Milestones: 2)
- **`PRJ-PORTAL`** (`Customer Portal Development`, Client: `CL-TEST-002`, Status: `active`, **Delayed** `endDate < now`, Milestones: 2)
- **`PRJ-WFM`** (`Internal Workforce Management Enhancement`, Internal, Status: `on_hold`)
- **`PRJ-QA`** (`Quality Assurance Automation`, Client: `CL-TEST-001`, Status: `completed`, Progress recalculated to `100%` via `projectProgressService.recalculate`)

## 5. Project Assignments (`ProjectAssignment`)
- 7 assignments across `PRJ-HRMS`, `PRJ-PORTAL`, `PRJ-WFM`, and `PRJ-QA`, including:
  - Dhinesh Kumar (`70%` on `PRJ-HRMS` + `50%` on `PRJ-PORTAL` = `120%` over-allocation test case)
  - Velmurugan S (`40%` Team Leader)
  - Daniel Thomas (`50%` + `40%` active, `100%` `completed` on `PRJ-QA`)
  - Sathish Kumar (`25%` `paused` on `PRJ-WFM`)

## 6. Tasks & Status History (`Task`, `TaskStatusHistory`)
- 14 tasks across all 4 projects covering `todo`, `in_progress`, `in_review`, and `completed`, including **2 overdue tasks** on `PRJ-PORTAL`, with append-only `TaskStatusHistory` transition entries.

## 7. Ticketing System (`Ticket`)
- `TK-TEST-001` (`open`, `critical`, SLA breached / `escalated: true`)
- `TK-TEST-002` (`in_progress`, `high`, includes both internal note and client-visible comment)
- `TK-TEST-003` (`waiting_for_response`, `medium`)
- `TK-TEST-004` (`resolved`, `low`, with `resolutionDetails`)

## 8. Time Tracking & Timesheets (`TimeEntry`, `ActiveTimer`, `Timesheet`)
- 5 non-overlapping `TimeEntry` records (`approved`, `pending`, `rejected`; `billable` and non-billable; `timer` and `manual`).
- 1 running `ActiveTimer` for Dhinesh Kumar on `PRJ-HRMS`.
- 4 weekly `Timesheet` records (`approved`, `submitted`, `resubmitted`, `rejected`) reconciled 1:1 with their `TimeEntry` durations.

## 9. Attendance, Leave, Holidays & Celebrations
- **Holidays (`Holiday`)**: 4 active holidays (`Republic Day`, `Independence Day`, `WorkSphere Foundation Day`, `Winter Optional Holiday`).
- **Attendance (`Attendance`)**: 20+ working days across current and previous month (excluding weekends, holidays, and approved leave) covering `present`, `late`, `half_day`, `absent`, and 1 `missing_checkout` for `IV-1201` today.
- **Leave (`LeaveType`, `EmployeeLeaveBalance`, `LeaveBalanceTransaction`, `LeaveRequest`)**: `ANNUAL`, `SICK`, `CASUAL` balances + `allocate` ledger entries; 1 `approved` leave (`deduct`), 1 `pending` leave (`reserve`), and 1 `rejected` leave.

## 10. Chat, Meetings, Repository, Reimbursements, EOD, Events, Notifications & Audit
- **Chat**: Project conversation for `PRJ-HRMS` with 4 members, 2 messages (including `@Velmurugan S` mention and reply), and 2 emoji reactions (`👍`, `🔥`).
- **Meetings**: 1 upcoming `scheduled` meeting (`HRMS Sprint 4 Review & Demo`) and 1 `completed` meeting (`Executive Portfolio Sync`) with notes and action items.
- **Project Repository**: Folder `Specifications` + 2 documents (`HRMS Functional Requirements.txt` internal-only, `Customer Portal Architecture Spec.txt` `clientVisible: true` v2) backed by real files in `backend/uploads/projects/`.
- **Reimbursements**: `RMB-TEST-001` (`submitted`), `RMB-TEST-002` (`approved` + `unpaid`), `RMB-TEST-003` (`paid`), `RMB-TEST-004` (`rejected`).
- **EOD Reports, Events, Notifications, Reminders, Audit Logs**: Linked EOD report, 3 `OrganizationalEvent` entries, 3 `Notification` items (read/unread), 1 pending `Reminder`, and 1 `AuditLog` marker.

## 11. Missing Module Dependencies / Notes
- `Task` schema supports `['todo', 'in_progress', 'in_review', 'completed']` (no `'blocked'` status enum).
- `Employee` schema does not have a separate `exitDate` field.
- Live MongoDB execution depends on `MONGODB_URI` reachability in the target environment.
