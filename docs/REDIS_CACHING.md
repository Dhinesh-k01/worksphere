# WorkSphere Redis Caching Architecture

WorkSphere uses `ioredis` with a **cache-aside** pattern and graceful degradation (if Redis is not configured or unavailable, requests fall back seamlessly to MongoDB Atlas).

## Cached Endpoints & TTLs

| Cache Key Pattern | Endpoint | TTL | Isolation / Rationale |
| --- | --- | --- | --- |
| `ws:meta:leave-types` | `GET /api/v1/meta/leave-types` | 300s | Organization-wide reference data; rarely changes |
| `ws:meta:roles` | `GET /api/v1/meta/roles` | 300s | Reference role list; invalidated on role create/update |
| `ws:dashboard:super_admin` | `GET /api/v1/dashboard` | 60s | Expensive multi-collection aggregations for admin overview |
| `ws:dashboard:hr` | `GET /api/v1/dashboard` | 60s | HR headcount, attendance trend, and department distribution |
| `ws:dashboard:pm:<employeeId>` | `GET /api/v1/dashboard` | 60s | Scoped to manager's employeeId for strict data isolation |
| `ws:dashboard:emp:<userId>` | `GET /api/v1/dashboard` | 60s | Scoped to userId so private tasks/notifications are never shared |

## Cache Invalidation Triggers
- **Role / Permission updates** (`role.service.ts`) → invalidates `ws:meta:roles`
- **Employee / Department / Project / Task / Attendance / Leave mutations** → invalidates `ws:dashboard:*` via non-blocking Redis `SCAN` + `DEL`.
