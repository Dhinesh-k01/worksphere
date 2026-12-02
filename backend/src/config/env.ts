import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';

const cwdEnv = path.resolve(process.cwd(), '.env');
const nestedEnv = path.resolve(process.cwd(), 'backend/.env');
const envPath = fs.existsSync(cwdEnv) ? cwdEnv : nestedEnv;

dotenv.config({ path: envPath });

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 5000,
  appName: process.env.APP_NAME || 'WorkSphere API',
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  mongodbUri: process.env.MONGODB_URI || '',
  mongoDbName: process.env.MONGODB_DB_NAME || 'worksphere',
  orgTimezone: process.env.ORG_TIMEZONE || 'Asia/Kolkata',
  redisUrl: process.env.REDIS_URL || '',
  jwtAccessSecret:
    process.env.JWT_ACCESS_SECRET || 'dev_fallback_access_secret_change_in_prod',
  jwtRefreshSecret:
    process.env.JWT_REFRESH_SECRET || 'dev_fallback_refresh_secret_change_in_prod',
  jwtAccessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
  jwtRefreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  cookieSecure: process.env.NODE_ENV === 'production',
  awsRegion: process.env.AWS_REGION || '',
  awsS3Bucket: process.env.AWS_S3_BUCKET || '',
  // Public URL of the frontend, used for links inside emails.
  appPublicUrl: process.env.APP_PUBLIC_URL || process.env.CORS_ORIGIN || 'http://localhost:5173',
  // Optional email delivery: HTTPS APIs (Brevo / Resend) work on Render Free Tier; SMTP works locally.
  brevoApiKey: process.env.BREVO_API_KEY || '',
  resendApiKey: process.env.RESEND_API_KEY || '',
  smtpHost: process.env.SMTP_HOST || '',
  smtpPort: Number(process.env.SMTP_PORT) || 587,
  smtpSecure: process.env.SMTP_SECURE === 'true',
  smtpUser: process.env.SMTP_USER || '',
  smtpPass: process.env.SMTP_PASS || '',
  smtpFrom: process.env.SMTP_FROM || '',
  // Initial password for accounts created by an administrator. Users must change it on first login.
  defaultUserPassword: process.env.DEFAULT_USER_PASSWORD || 'Test@123',
  // Disable the in-process scheduler (e.g. for one-off scripts).
  schedulerEnabled: process.env.SCHEDULER_ENABLED !== 'false',
} as const;
