import request from 'supertest';
import app from '../../app.js';
import { connectDatabase, disconnectDatabase } from '../../config/database.js';

export const setupTestDb = async () => {
  await connectDatabase();
};

export const teardownTestDb = async () => {
  await disconnectDatabase();
};

export const loginAsAdmin = async (): Promise<string> => {
  const res = await request(app)
    .post('/api/v1/auth/login')
    .send({
      email: process.env.DEV_ADMIN_EMAIL || 'admin.worksphere@gmail.com',
      password: process.env.DEV_ADMIN_PASSWORD || 'Admin@123',
    });
  if (res.status !== 200) {
    throw new Error(`Admin login failed (${res.status}). Ensure db:seed and db:seed:dev were run.`);
  }
  return res.body.data.accessToken as string;
};
