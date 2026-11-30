# WorkSphere — System Architecture

## High-Level Architecture

```mermaid
flowchart LR
  Client["React + Vite + MUI SPA"] -->|"HTTPS / REST & WS"| Nginx["Nginx Reverse Proxy & Load Balancer"]
  Nginx -->|"/api/* (Round-Robin)"| B1["Node.js / Express Instance 1"]
  Nginx -->|"/api/* (Round-Robin)"| B2["Node.js / Express Instance 2"]
  Nginx -->|"/socket.io/* (ip_hash + WS)"| B1
  Nginx -->|"/socket.io/* (ip_hash + WS)"| B2

  B1 --> Atlas[("MongoDB Atlas (Primary DB + Transactions)")]
  B2 --> Atlas
  B1 --> Redis[("Redis (Cache + BullMQ)")]
  B2 --> Redis
  B1 --> S3["AWS S3 (Uploads)"]
  B2 --> S3
```

## Authentication & Refresh Token Rotation Flow

```mermaid
sequenceDiagram
  participant U as React Client
  participant A as Express API
  participant DB as MongoDB Atlas

  U->>A: POST /api/v1/auth/login
  A->>DB: Verify bcrypt hash & store SHA-256 refresh token
  A-->>U: accessToken (memory) + httpOnly ws_refresh_token + ws_csrf_token
  U->>A: GET /api/v1/dashboard (Authorization: Bearer accessToken)
  A-->>U: 401 Unauthorized (if expired)
  U->>A: POST /api/v1/auth/refresh (Cookie + X-CSRF-Token)
  A->>DB: Validate token, revoke old, detect reuse, issue rotated token
  A-->>U: New accessToken + rotated cookies
```
