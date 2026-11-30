# WorkSphere — REST API Documentation

Base URL: `/api/v1`

All responses follow a standard envelope:
```json
{
  "success": true,
  "message": "...",
  "data": {},
  "meta": { "page": 1, "limit": 10, "totalItems": 25, "totalPages": 3 },
  "timestamp": "2026-11-27T10:00:00.000Z"
}
```

## Endpoints by Module

### Health & Metadata
- `GET /health` — Service, MongoDB Atlas, Redis, cache stats, and instance hostname
- `GET /meta/enums` — Canonical status/priority enums
- `GET /meta/leave-types` — Active leave types (Redis-cached)
- `GET /meta/roles` — Active roles (Redis-cached)
- `GET /meta/permissions` — Paginated permissions

### Authentication (`/auth`)
- `GET /auth/csrf-token` — Issue CSRF double-submit cookie
- `POST /auth/register` — Register user (`employee` role)
- `POST /auth/login` — Authenticate & issue JWT + `httpOnly` refresh cookie
- `POST /auth/refresh` — Rotate refresh token (requires `X-CSRF-Token`)
- `POST /auth/logout` — Revoke refresh token & clear cookies (requires `X-CSRF-Token`)
- `POST /auth/forgot-password` / `POST /auth/reset-password`
- `GET /auth/me` — Current authenticated user profile, roles, permissions, menuKeys

### Roles & Users (`/roles`, `/users`)
- `GET /roles`, `GET /roles/:id`, `POST /roles`, `PATCH /roles/:id`, `PUT /roles/:id/permissions` (`roles.manage`)
- `GET /users`, `PUT /users/:id/roles` (`users.manage` or `roles.manage`)

### Dashboard & Analytics (`/dashboard`, `/reports`)
- `GET /dashboard` — Role-adaptive MongoDB aggregation dashboard
- `GET /reports/overview` — Analytics overview (`reports.read`)
- `GET /reports/export?type=...` — CSV export (`reports.read`)

### Employees & Departments (`/employees`, `/departments`)
- `GET /departments`, `GET /departments/:id`, `POST /departments`, `PATCH /departments/:id`
- `GET /employees`, `GET /employees/:id`, `POST /employees`, `PATCH /employees/:id`, `PATCH /employees/:id/deactivate`, `POST /employees/:id/documents`

### Projects & Tasks (`/projects`, `/tasks`)
- `GET /projects`, `GET /projects/:id`, `POST /projects`, `PATCH /projects/:id`, `POST /projects/:id/attachments`
- `GET /tasks`, `GET /tasks/:id`, `POST /tasks`, `PATCH /tasks/:id`, `PATCH /tasks/:id/status`, `POST /tasks/:id/comments`, `POST /tasks/:id/attachments`

### Attendance & Leave (`/attendance`, `/leave`)
- `GET /attendance/today`, `GET /attendance`, `POST /attendance/check-in`, `POST /attendance/check-out`
- `GET /leave/balances`, `GET /leave/requests`, `POST /leave/requests`, `PATCH /leave/requests/:id/approve`, `PATCH /leave/requests/:id/reject`, `PATCH /leave/requests/:id/cancel`

### Notifications, Audit Logs, Jobs & Storage
- `GET /notifications`, `GET /notifications/unread-count`, `PATCH /notifications/:id/read`, `PATCH /notifications/read-all`
- `GET /audit-logs` (`audit.read`)
- `GET /jobs/queues/stats`, `POST /jobs/bulk-import/employees`, `POST /jobs/reports`, `GET /jobs/:queueName/:jobId`
- `POST /storage/presign-upload` — Pre-signed AWS S3 upload URL

## Advanced Features (Leave Balances, Task Transitions, Chat, EOD, Reminders)

The endpoints, socket events, permissions and behaviour changes added by the
advanced feature set are documented in
[`ADVANCED_FEATURES_PROGRESS.md`](../ADVANCED_FEATURES_PROGRESS.md#api-additions).
Notable breaking change: `PATCH /api/v1/tasks/:id/status` now requires a
`reason` (10–500 characters), and `PATCH /api/v1/tasks/:id` no longer accepts
`status`.
