# WorkSphere — MongoDB Database Architecture

## Collection Relationship Diagram

```mermaid
erDiagram
  USERS ||--o{ REFRESH_TOKENS : "has"
  USERS }o--o{ ROLES : "assigned"
  ROLES }o--o{ PERMISSIONS : "grants"
  USERS ||--o| EMPLOYEES : "linked_to"
  DEPARTMENTS ||--o{ EMPLOYEES : "contains"
  EMPLOYEES ||--o{ PROJECTS : "manages_or_joins"
  PROJECTS ||--o{ TASKS : "contains"
  TASKS ||--o{ TASK_COMMENTS : "has"
  TASKS ||--o{ TASK_ATTACHMENTS : "has"
  EMPLOYEES ||--o{ ATTENDANCE : "logs"
  EMPLOYEES ||--o{ EMPLOYEE_LEAVE_BALANCES : "holds"
  LEAVE_TYPES ||--o{ EMPLOYEE_LEAVE_BALANCES : "defines"
  EMPLOYEES ||--o{ LEAVE_REQUESTS : "submits"
  USERS ||--o{ NOTIFICATIONS : "receives"
  USERS ||--o{ AUDIT_LOGS : "triggers"
```

## Indexing Strategy
- **Unique Indexes**: `users.email`, `employees.employeeCode`, `employees.email`, `departments.code`, `projects.code`, `attendance.{employeeId, dateKey}`, `employee_leave_balances.{employeeId, leaveTypeId, year}`.
- **Compound Indexes**: `tasks.{projectId, status}`, `tasks.{assigneeId, status}`, `leave_requests.{employeeId, status}`, `notifications.{recipientUserId, isRead, createdAt}`.
- **Text Search Index**: `employees` (`firstName`, `lastName`, `email`, `employeeCode`, `designation`).
- **TTL Indexes**: `refresh_tokens.expiresAt` (`expireAfterSeconds: 0`), `audit_logs.createdAt` (365-day retention).
