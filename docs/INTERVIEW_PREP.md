# WorkSphere — Technical Interview Preparation Guide

## 1. Architecture & Design Decisions
- **Modular Monolith**: Layered separation (`controllers` -> `services` -> `repositories` -> `models`) keeps business logic testable and allows extracting modules into microservices later without premature distributed-systems overhead.
- **Stateless Horizontal Scaling**: JWT access tokens + shared MongoDB Atlas + shared Redis allow Nginx to round-robin requests across `backend-1` and `backend-2` without sticky sessions for REST APIs.

## 2. Authentication & Security Highlights
- **Access vs Refresh Tokens**: Short-lived JWT access tokens are stored **only in memory** on the React client (mitigating XSS exfiltration), while long-lived opaque refresh tokens are stored as **SHA-256 hashes** in MongoDB and delivered via `httpOnly` cookies.
- **Token Rotation & Reuse Detection**: Every `/auth/refresh` revokes the previous token and issues a new one in the same `familyId`. If a previously revoked token is replayed, the entire token family is revoked immediately.
- **CSRF Protection**: Double-submit cookie (`ws_csrf_token` + `X-CSRF-Token` header) protects cookie-authenticated endpoints.
- **Defense in Depth**: Helmet headers, strict CORS, rate limiting, Zod schema validation, NoSQL `$`/`.` key sanitization, and backend `requirePermissions` RBAC enforcement.

## 3. MongoDB & Transactional Integrity
- **Leave Approval Workflow**: Uses `withTransaction` (MongoDB multi-document ACID transactions with transient error retry) + atomic conditional `findOneAndUpdate({ _id, status: 'pending' })` to prevent concurrent double-approval and keep `LeaveRequest`, `EmployeeLeaveBalance`, `Notification`, and `AuditLog` consistent.
- **Indexing & Query Optimization**: Unique, compound, text, and TTL indexes; `lean()` read queries; field projections; and server-side pagination.

## 4. Redis, BullMQ & Socket.IO
- **Cache-Aside**: Caches `/meta/*` (300s) and user/role-isolated `/dashboard` aggregations (60s), invalidated via non-blocking `SCAN` + `DEL` on mutations, with graceful fallback to MongoDB if Redis is offline.
- **Async Offloading**: BullMQ handles bulk employee imports (idempotent upserts), async report generation, and notification delivery with exponential backoff retries.
- **Real-Time**: Socket.IO authenticates JWTs during the WebSocket handshake and scopes events to `user:<userId>` and `project:<projectId>` rooms.
