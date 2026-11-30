# WorkSphere AWS Deployment Guide

## Architecture
- **Compute**: AWS EC2 (Ubuntu 24.04 LTS, `t3.medium` or higher) running Docker & Docker Compose
- **Reverse Proxy & Load Balancer**: Nginx container (`nginx:1.27-alpine`) routing `/api/` round-robin across `backend-1` & `backend-2` and `/socket.io/` with WebSocket upgrade
- **Database**: MongoDB Atlas (M10+ or M0 cluster with EC2 Elastic IP allowlisted)
- **Cache & Queues**: Redis 7 container (`redis:7-alpine`) shared by both backend instances
- **Object Storage**: AWS S3 bucket for employee documents, profile photos, project & task attachments (`POST /api/v1/storage/presign-upload`)

## 1. AWS S3 Bucket Setup
1. Create a private or CORS-configured S3 bucket (e.g. `worksphere-prod-uploads`).
2. Add a CORS policy allowing `PUT` and `GET` from your production domain.
3. Create an IAM user/role with `s3:PutObject` and `s3:GetObject` on `arn:aws:s3:::worksphere-prod-uploads/*`.

## 2. MongoDB Atlas Network & Security
1. Enable **Database Access** with a dedicated least-privilege application user.
2. Under **Network Access**, allowlist only your EC2 Elastic IP (never `0.0.0.0/0` in production).
3. Copy the SRV connection string into `backend/.env` as `MONGODB_URI`.

## 3. EC2 Server Provisioning
```bash
sudo apt-get update && sudo apt-get install -y docker.io docker-compose-plugin git
sudo mkdir -p /opt/worksphere && cd /opt/worksphere
git clone <your-repo-url> .
cp backend/.env.example backend/.env
# Populate backend/.env with MONGODB_URI, JWT secrets, AWS S3 credentials
docker compose up -d --build
docker compose exec backend-1 node dist/scripts/syncIndexes.js
docker compose exec backend-1 node dist/scripts/seed.js
```

## 4. GitHub Actions CI/CD Secrets
Configure these repository secrets in GitHub (`Settings -> Secrets and variables -> Actions`):
- `EC2_HOST`: EC2 public IP or domain
- `EC2_USER`: `ubuntu`
- `EC2_SSH_KEY`: Private SSH key for EC2 deployment
