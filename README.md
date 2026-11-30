# WorkSphere — Enterprise Operations Management Platform

WorkSphere is a full-stack, production-style Enterprise Operations Management Platform built with **React, TypeScript, Vite, Material UI, Redux Toolkit, Node.js, Express, MongoDB Atlas, Redis, BullMQ, Socket.IO, Docker, and Nginx**.

## Key Features
- **Authentication & Security**: JWT access tokens (in-memory), `httpOnly` refresh token rotation with reuse detection, double-submit CSRF protection, `bcryptjs` hashing, Zod validation, Helmet, rate limiting, and NoSQL injection sanitization.
- **Configurable RBAC**: Permission-based backend authorization (`requirePermissions`), multi-role user assignment, dynamic menu visibility, and Role/Permission management UI.
- **Core Enterprise Modules**:
  - Role-adaptive Dashboards (`Super Admin`, `HR Manager`, `Project Manager`, `Employee`) powered by MongoDB aggregation pipelines.
  - Employee & Department Management (server-side search/filter/pagination, manager references, deactivation, document metadata).
  - Project & Task Management (Table & Kanban views, comments, attachments, overdue tracking).
  - Attendance & Leave Management (org-timezone check-in/out, late tracking, transactional leave submission/approval/rejection/cancellation).
  - Real-Time Notifications (Socket.IO) & Immutable Audit Logs.
  - Analytics & CSV Reporting.
- **Scalability & DevOps**: Redis cache-aside, BullMQ background workers, Docker Compose with Nginx round-robin load balancing across 2 stateless backend instances, AWS S3 pre-signed uploads, Jest + Supertest integration tests, Postman collection, k6 load scripts, and GitHub Actions CI/CD.

## Documentation
- [System Architecture](docs/ARCHITECTURE.md)
- [MongoDB Database Architecture](docs/DATABASE_ARCHITECTURE.md)
- [REST API Documentation](docs/API_DOCUMENTATION.md)
- [Redis Caching Architecture](docs/REDIS_CACHING.md)
- [AWS Deployment Guide](docs/AWS_DEPLOYMENT.md)
- [Load Testing Guide](docs/LOAD_TEST_REPORT.md)
- [Interview Preparation Guide](docs/INTERVIEW_PREP.md)
- [Phase Progress Log](PHASE_PROGRESS.md)

## Quick Start (Local Development)

### 1. Backend
```bash
cd backend
cp .env.example .env
# Set MONGODB_URI and JWT secrets in backend/.env
npm install
npm run db:indexes
npm run db:seed
npm run db:seed:dev   # Creates dev Super Admin: admin@worksphere.local / Admin@123
npm run dev
```

### 2. Frontend
```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

### 3. Run Automated Tests
```bash
cd backend
npm test
```

### 4. Run Full Stack with Docker & Nginx Load Balancing
```bash
docker compose up --build -d
```
