# WorkSphere — Advanced Features Progress

Leave balances · Kanban transitions with reason history · Task notifications & team chat · EOD reporting · 8:30 PM IST checkout reminders.

## Status overview

| Phase | Title | Status |
| --- | --- | --- |
| 1 | Audit of leave, attendance, task, notification and profile modules | ✅ Done |
| 2 | Employee leave balance management | ✅ Done |
| 3 | Leave balances in employee profiles | ✅ Done |
| 4 | Leave Management filters & UI | ✅ Done |
| 5 | Kanban drag-and-drop | ✅ Done |
| 6 | Mandatory status-change reasons & permanent history | ✅ Done |
| 7 | Task assignment notifications | ✅ Done |
| 8 | Project chat & task discussions | ✅ Done |
| 9 | EOD reporting | ✅ Done |
| 10 | 8:30 PM IST checkout reminders & sound alerts | ✅ Done |
| 11 | Backend authorization & data consistency | ✅ Done |
| 12 | Testing, fixes & documentation | ✅ Done (see *Verification* and *Not verified*) |

## Deploying to an existing database

```bash
cd backend
npm install
npm run db:migrate:advanced   # idempotent, additive — safe to re-run
```

The migration:
- upserts 15 new permissions;
- **adds** (`$addToSet`) them to the existing system roles, so custom edits to those roles are kept;
- creates the **Team Leader**, **Director** and **Managing Director** roles if they don't exist;
- creates the hourly **Permission** leave type (12 hours/year, adjustable) and backfills `unit` on existing leave data;
- writes one baseline status-history entry for tasks that have none;
- syncs indexes for new and changed collections.

Fresh installs get the same setup from `npm run db:seed`.

Optional environment variables (see `backend/.env.example`): `REDIS_URL` (BullMQ), `SMTP_*` (EOD emails), `APP_PUBLIC_URL`, `SCHEDULER_ENABLED`, and AWS S3 settings (chat attachments).

---

## Phase 1 — Audit findings

| Area | Finding | Resolution |
| --- | --- | --- |
| Leave | `employee_leave_balances` existed with pending tracking, but approval did not re-check balance or overlaps | Approval now re-validates both inside the transaction |
| Leave | Notifications were emitted over Socket.IO *inside* the transaction, before commit | Persisted in-session, emitted after commit |
| Leave | Approved leave could not be cancelled; there were no hourly units; new leave types never reached employees who already had balances that year | Cancellation policy, `unit: days/hours`, per-type idempotent balance creation |
| Leave | Search used unescaped user input in `$regex` | Escaped (`utils/regex.ts`) |
| Tasks | Any `task.update` holder could set any status via `PATCH /tasks/:id` or `/status`, with no reason or history | Dedicated transition service; status removed from the generic update |
| Tasks/Projects | Lists and details were unscoped (every employee saw every project's tasks) | Scoped to participants unless `project.view_all` |
| Socket.IO | `project:join` accepted any existing project id (no membership check) | Server-side authorization on every room join |
| Socket.IO | The client captured the access token once, so reconnects after the 15-minute expiry failed | Token supplied by callback, refreshed on auth errors |
| Projects | No Team Leader field | `Project.teamLeaderId` added (form, API, detail view) |
| Platform | No settings store, no email infrastructure, Redis not configured locally | `app_settings`, optional SMTP, BullMQ with an in-process fallback |

## Phase 2–4 — Leave balances, profiles, filters

**Calculation.** `Available = Allocated + Carry Forward − Approved Used`. Pending is tracked separately and shown separately. A new request is accepted only if `Available − Pending ≥ requested`, so pending requests can't overbook the balance. Hourly types (Permission) count in hours (`HH:mm` window, minimum 15 minutes, single day, overlap check by time window).

**Lifecycle.**

| Event | Effect |
| --- | --- |
| Submit | `pending += qty` and a `reserve` ledger entry |
| Approve | Re-checks balance and overlaps; `used += qty`, `pending −= qty`, `deduct` ledger entry |
| Reject | `pending −= qty`, `release` ledger entry |
| Cancel a pending request (owner) | `release` |
| Cancel an approved request | Allowed for the owner or an approver, only before the start date (org timezone); `used −= qty`, `restore` ledger entry |
| HR adjustment | `PATCH /leave/balances/:id/adjust` with a reason; audited, `adjust` ledger entry |

Carry-forward is computed when a new year's balance is created: `min(carryForwardLimit, unused balance from the previous year)`.

**Consistency.**
- Every balance change runs in a MongoDB transaction.
- The transaction first bumps a `version` on all of the employee's balances for that year. That forces concurrent transactions on the same employee to conflict and retry, which serializes them.
- A status change only applies if the request is still in the expected status (`status: 'pending'` filter), so a request can only be approved once.
- A unique `leave_balance_transactions.idempotencyKey` (for example `deduct:<requestId>`) makes a double deduction impossible.
- `withTransaction` now retries write conflicts with jittered backoff. If the conflict persists it returns a **409** instead of a 500 (this was found by the concurrency test).
- Self-approval is blocked unless the reviewer holds `leave.balance.manage`.

**UI.**
- `LeaveBalanceCards`: progress bars showing used and pending, plus allocated, carry-forward, used and pending figures, in days or hours.
- `EmployeeLeaveSection`: year selector, balance cards, and a server-paginated history with leave-type and status filters. It refreshes live on the `leave:balance_updated` event.
- Used in **Profile & Settings** (your own leave) and the **Employee details** dialog (needs `leave.balance.read`; adjustments need `leave.balance.manage`).
- Filter alignment: the misalignment came from date pickers rendering at medium height (56 px) next to small selects (40 px). Filters now use a grid layout (`DataTableToolbar layout="grid"`) with a fixed 40 px height, clearable `FilterSelect` dropdowns, clearable date pickers with min/max bounds, a year filter, removable active-filter chips, and Clear Filters / Clear All. All filters are applied server-side with pagination.

## Phase 5–6 — Kanban drag-and-drop & mandatory reasons

- `@dnd-kit/core` (maintained, React 19 compatible).
  - Pointer sensor with a 6 px activation distance, so a click still opens the task.
  - Keyboard sensor.
  - Drag overlay, highlighted drop targets, and a loading overlay on the card while it saves.
  - Cards the user can't move show a lock icon and can't be dragged.
- Dropping a card **does not move it**. It opens `StatusChangeDialog`, which shows the task, its current and new status, and a mandatory reason (10–500 characters). The card changes column only after the backend confirms. If the request fails, the card stays in its original column and the error is shown. On a 409 the board reloads.
- The table-view status select and the task details page use the same dialog (`useTaskTransition`).
- **Backend — `taskStatus.service.ts`:**
  - validates the task, access, target status and reason;
  - updates with optimistic concurrency (`{ _id, status: previous }`, plus an optional client `expectedStatus` → 409 on mismatch);
  - appends a `task_status_history` record;
  - writes an audit log entry and creates notifications;
  - all in one transaction. Socket events are sent after commit.
  - `PATCH /tasks/:id` now rejects `status` (400), so the reason requirement can't be bypassed.
- **Transition rules:**
  - Moving a task requires `task.status.update`.
  - Without `task.status.manage`, the user must be the task's assignee, reporter, project manager or team leader.
  - Moving a task **into Completed** also requires `task.status.complete` or being the reporter, PM or TL.
  - Reopening (Completed → anything) is allowed for the assignee, and also requires a reason.
- **History** is append-only. The model's pre-hooks block update and delete. The very first entry (`previousStatus: null`, "Task created") is written when the task is created.
- **Task details page** `/tasks/:id` has three tabs:
  - **Overview** (description, comments);
  - **History** (a timeline showing who, when, from → to, the reason, and a "Reopened" badge);
  - **Discussion** (the task chat).
- "Overdue" is shown as a badge, not a Kanban column. The existing business logic has no `overdue` status; it's derived from the due date.

## Phase 7 — Task assignment notifications

- Sent when a task is created with an assignee, and when the assignee changes later. Self-assignment doesn't notify.
- Notifications now carry `actionUrl`, `actionLabel`, `metadata` (task title, project name and code, assigned-by, priority, deadline) and an optional unique `dedupeKey`.
- Real-time: `notification:new` and `notification:count` go to the private `user:<id>` room.
- The client shows a toast with a **View Task** button and plays a chime when allowed.
- Clicking a notification (popover, toast or the `/notifications` history page) marks it read and navigates to `actionUrl`.
- Notifications persist in MongoDB and are listed on reload or the next login. The unread count is re-synced after a socket reconnect.

## Phase 8 — Project chat & task discussions

- **Collections:**
  - `conversations` — one per project and one per task (partial unique indexes);
  - `conversation_members` — per-user read state;
  - `messages` — indexed `{ conversationId, createdAt, _id }` for cursor pagination.
- **Membership is not stored as an authoritative list.** It is derived on every request from the live data:
  - project chat: project manager, team leader and members;
  - task discussion: assignee, reporter (assigner), project manager and team leader;
  - users with `project.view_all` can also participate.
  - Removing someone from a project revokes their chat access immediately.
- **Security:**
  - non-participants get a 404;
  - socket `chat:join` / `project:join` are authorized on the server, with permissions reloaded on each join;
  - the sender is always the authenticated user — the request schema has no `senderId`, and a spoof attempt is tested;
  - per-user rate limit of 30 messages per minute.
- **Features:**
  - real-time delivery, cursor-paginated history (load earlier messages on scroll);
  - sender name and avatar, timestamps, day separators, auto-scroll;
  - "Seen by" read receipts, unread counts per conversation, a badge on the nav item, and toasts outside the chat page;
  - empty, loading and error states.
- **Attachments:** images and files go to S3 through the existing pre-signed upload flow (folder `chat/`). Type and size are checked on both client and server (≤ 10 MB), and the file URL must sit under the bucket's `chat/` prefix. The attachment button only appears when S3 is configured (`GET /storage/status`).
- Chat messages update unread counts and real-time events. They are not written as `notifications` documents, which would flood the notification center.

## Phase 9 — EOD reporting

- **Trigger: checkout.** `POST /attendance/check-out` accepts an optional `eod` work update. One transaction:
  1. a conditional checkout (`checkOutAt` must not exist yet, so a double checkout is impossible);
  2. the `eod_reports` record (unique `{ employeeId, dateKey }`);
  3. an audit entry.

  Generation and delivery are then dispatched to the background, so checkout never waits for them.
- **Trigger: scheduled.** For employees who never check out, the configured policy auto-generates the report (default 23:30 org time). It also catches up on the previous day after downtime.
- **Content:**
  - employee and attendance snapshot;
  - system-tracked task activity: assigned, completed today, in progress, pending, moved to review, overdue, and status changes with their reasons;
  - per-project summaries for employees on several projects.

  The employee's own update is stored separately (`workUpdate`) and labelled separately in the UI and email. Nothing is inferred as "work completed" from task status.
- **Recipients** come from the live hierarchy:
  - project manager and team leader of every related project;
  - the reporting manager;
  - users whose role grants `eod.receive_all` (Director, Managing Director).

  There are no hard-coded addresses. A person holding several roles gets one delivery, which lists all of their roles. The employee is excluded.
- **Delivery:**
  - in-app notification per recipient (deduplicated);
  - email per recipient if SMTP is configured (otherwise recorded as `not_configured`);
  - per-recipient status and delivery timestamp;
  - report status: `queued / processing / delivered / partially_delivered / failed`.
- **Retries:**
  - an atomic claim (`attempts < 5`) prevents double processing;
  - BullMQ retries with exponential backoff;
  - the in-process fallback retries 3 times;
  - the scheduler's recovery sweep re-dispatches queued or failed reports;
  - `POST /eod/reports/:id/retry` is available for `eod.manage`.
- **UI:**
  - the checkout dialog shows a read-only preview of system-tracked activity and the EOD form (required when the policy says so);
  - **EOD Reports** page (`/eod-reports`) with search, report scope, status and date filters, plus a detail view (snapshot, both sections, by-project table, recipients and delivery status).
- **Visibility:**
  - own reports with `eod.read`;
  - reports you received with `eod.read.team`;
  - all reports with `eod.read.all`.
  - No edit endpoint exists.

## Phase 10 — Checkout reminders & sound

- **Scheduling:** a minute tick evaluates the configured reminder time (default **20:30 Asia/Kolkata**) in the organization timezone. The server's local timezone is never used (`utils/orgTime.ts`).
  - With Redis, the tick is a BullMQ job scheduler (`upsertJobScheduler`, every 60 s) and runs on one worker.
  - Without Redis, an in-process ticker runs with the same database-level idempotency. It also runs once 5 s after startup, so a restart after 20:30 still sends the day's reminders.
- **Eligibility:** checked in today on or before the reminder time, not checked out, and today is a configured working day. The record is re-checked just before sending.
- **Idempotency:** a unique `attendance_reminders` record `{ employeeId, dateKey, type }` plus a notification `dedupeKey`. This holds across restarts, retries and multiple instances.
- **Delivery:**
  - a persisted `checkout_reminder` notification (with the **Check Out Now** action);
  - the `attendance:checkout_reminder` socket event opens a popup (dismissible, with **Check Out Now** → `/attendance?checkout=1`, which opens the checkout and EOD flow);
  - a chime that plays at most once per reminder.
- **Offline:** after login, an unread reminder for today is shown as the popup — but only if the employee is still checked in.
- **Sound:**
  - synthesized with Web Audio (no asset to load);
  - unlocked only after the first user gesture, as browser autoplay rules require;
  - at most once per notification and throttled;
  - on/off toggle and a test button under **Profile → Notification Preferences**.
  - Nothing plays while the browser is closed: browser push isn't implemented, so those notifications wait in the notification center.
- **Settings** (`attendance.reminder.configure`; the Attendance page has a **Reminder & EOD Settings** tab): reminder on/off and time, working days, EOD required on checkout, auto-EOD on/off and time. The auto-EOD time must be later than the reminder.
- **Cross-session:** checking out in one tab emits `attendance:updated`, which refreshes other tabs and closes any open reminder. A second checkout returns 409, and the UI then shows the current state.

## Phase 11 — Authorization & consistency summary

**New permissions** (in `backend/src/config/permissions.ts`):

| Area | Permissions |
| --- | --- |
| Leave | `leave.balance.read`, `leave.balance.manage` |
| Projects & tasks | `project.view_all`, `task.status.update`, `task.status.complete`, `task.status.manage`, `task.history.read` |
| Chat | `chat.project`, `chat.task` |
| EOD | `eod.read`, `eod.read.team`, `eod.read.all`, `eod.receive_all`, `eod.manage` |
| Reminders | `attendance.reminder.configure` |

`super_admin` receives all of them except `eod.receive_all`, which marks someone as an EOD recipient rather than granting access.

**Audit logs** record: leave balance adjustments, every task status change, settings changes, EOD retries, and leave submit/approve/reject/cancel.

**Data retention (TTL indexes):**

| Collection | Retention |
| --- | --- |
| `notifications` | 180 days |
| `eod_reports` | 2 years |
| `attendance_reminders` | 90 days |
| `scheduler_runs` | 60 days |
| `audit_logs` | 365 days (unchanged) |

### Behaviour changes to review

1. **Project and task visibility is scoped.** Project managers and employees now see only projects they manage, lead or belong to, plus tasks they are assigned to or reported. Only roles with `project.view_all` (Super Admin, Director, MD) see everything.
2. **Only the project's manager or team leader can edit a project**, unless the user has `project.view_all`.
3. **Completing a task** requires the reporter, PM or TL, or `task.status.complete`. Plain employees can move their tasks up to In Review and can reopen them.
4. **Leave can't span two calendar years**; submit one request per year.

## API additions

| Method & path | Purpose |
| --- | --- |
| `GET /leave/balances?year` | Own balances (new shape: `allocated`, `carryForward`, `used`, `pending`, `available`, `bookable`, `unit`) |
| `GET /leave/employees/:employeeId/balances?year` | Employee balances (self or `leave.balance.read`) |
| `GET /leave/employees/:employeeId/history` | Leave history, filters: `year`, `leaveTypeId`, `status` |
| `PATCH /leave/balances/:id/adjust` | HR adjustment (`leave.balance.manage`) |
| `GET /leave/balances/:id/transactions` | Balance ledger |
| `PATCH /leave/requests/:id/cancel` | Now accepts `{ reason }`; handles approved leave |
| `POST /leave/requests` | Now accepts `startTime` / `endTime` for hourly types |
| `PATCH /tasks/:id/status` | `{ status, reason, expectedStatus? }` (reason required) |
| `GET /tasks/:id/history` | Status history timeline |
| `GET /tasks/:id/transitions` | Allowed target statuses for the current user |
| `GET /chat/conversations` · `GET /chat/unread-count` | Conversation list and unread total |
| `GET /chat/projects/:projectId/conversation` · `GET /chat/tasks/:taskId/conversation` | Get or create a conversation |
| `GET/POST /chat/conversations/:id/messages` · `POST …/read` | Messages (cursor `before`, `limit`) and read receipts |
| `POST /attendance/check-out` | Now accepts `{ eod }`; response includes `eodReport` |
| `GET /eod/preview` · `GET /eod/reports` · `GET /eod/reports/:id` · `POST /eod/reports/:id/retry` | EOD |
| `GET/PATCH /settings/attendance` | Reminder and EOD policy |
| `GET /storage/status` | Whether S3 attachments are available |
| `GET /notifications?type=&unreadOnly=` | Type filter added |

**Socket events.**
- Client → server (acknowledged and authorized): `project:join`, `chat:join`, plus `…:leave`.
- Server → client: `notification:new`, `notification:count`, `task:created`, `task:updated`, `task:status_changed`, `chat:message`, `chat:read`, `chat:activity`, `chat:unread`, `attendance:checkout_reminder`, `attendance:updated`, `leave:updated`, `leave:balance_updated`.

---

## Phase 12 — Verification

| Check | Result |
| --- | --- |
| Backend `npm run typecheck` / `npm run build` | ✅ pass |
| Frontend `tsc -b` / `npm run build` | ✅ pass (the existing single-bundle >500 kB size warning remains) |
| Backend Jest (against the configured MongoDB Atlas) | ✅ **7 suites, 28 tests passing**: the original 10, plus 15 in `advancedFeatures.test.ts` and 3 in `realtime.test.ts` |
| Server boot smoke test | ✅ health OK; new endpoints return 401 without a token |

**Covered by `advancedFeatures.test.ts`:**
- Leave:
  - casual, annual, sick and hourly permission requests;
  - pending doesn't deduct; approval deducts once; a second approval returns 409 and leaves a single ledger deduction;
  - two concurrent approvals → exactly one 200 and one 409, and hours are deducted once;
  - rejection releases pending; cancelling approved leave restores the balance;
  - permission time windows can't overlap;
  - balance visibility (403 for unrelated employees); self-approval blocked.
- Tasks:
  - the assignment notification carries project, priority and assigned-by;
  - a missing or short reason returns 400; direct `PATCH` of status returns 400; a stale `expectedStatus` returns 409;
  - To Do → In Progress → In Review; completion by the assignee is blocked (403) and allowed for the manager;
  - reopening requires a reason; the full five-entry history is preserved in order;
  - history can't be modified;
  - outsiders get 404 on the task, its history, the project and the task list.
- Chat:
  - members can chat; the sender is derived even when spoofed;
  - cursor pagination; unread count and mark-read; empty messages rejected;
  - task discussion works; outsiders are blocked everywhere.
- EOD and checkout:
  - one report per checkout; a duplicate checkout returns 409 without a duplicate report;
  - delivered status; the manager who is both PM and reporting manager receives exactly one delivery listing both roles; the employee isn't a recipient;
  - status-change reasons are included; reprocessing is a no-op;
  - visibility: owner and manager can read the report, an outsider gets 404;
  - a failed generation goes to `failed`, counts the attempt, and the claim can be retried.
- Reminders:
  - the 20:30 IST → 15:00 UTC conversion is independent of the server timezone;
  - nothing is sent before the reminder time;
  - only the still-checked-in employee is reminded, once (a second sweep sends 0);
  - an already-checked-out employee is skipped;
  - the reminder is persisted for offline users with the checkout action;
  - checkout works after the reminder and nothing is re-sent.

**Covered by `realtime.test.ts`:** sockets with invalid tokens are rejected; the live `task_assigned` notification and unread count reach only the assignee; project and conversation rooms are authorized on the server; live chat delivery doesn't leak to an outsider.

### Not verified / pending

- **No UI was clicked through in a browser.** The frontend typechecks and builds, but drag-and-drop feel, dialogs, toasts, sound playback and responsive layouts still need a manual pass.
- **The BullMQ path didn't run.** `REDIS_URL` isn't set locally, so the queue, job scheduler and workers were typechecked but not executed. The in-process fallback is what the tests exercised.
- **Email and S3 aren't configured here.** SMTP delivery and the chat attachment upload weren't tested end-to-end; without them, delivery is recorded as `not_configured` and the attachment button is hidden.
- **Holidays aren't supported.** The codebase has no holiday model, so only working days are configurable.
- **Leave day counting is unchanged.** It still counts inclusive calendar days (the existing rule), with no weekend or holiday exclusion.
- **The global API rate limit may be tight.** It's 300 requests per 15 minutes per IP, which chat-heavy usage could hit; consider raising it.
- **Not updated:** the Postman collection. `docs/API_DOCUMENTATION.md` only links to the API additions above.
