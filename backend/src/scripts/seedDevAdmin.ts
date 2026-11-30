import bcrypt from 'bcryptjs';
import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { env } from '../config/env.js';
import { Role, User } from '../models/index.js';

const seedDevAdmin = async () => {
  if (env.nodeEnv === 'production') {
    throw new Error('Development admin seed must not be run in production.');
  }

  await connectDatabase();

  const superAdminRole = await Role.findOne({ slug: 'super_admin' });
  if (!superAdminRole) {
    throw new Error('Super Admin role not found. Run "npm run db:seed" first.');
  }

  const email = process.env.DEV_ADMIN_EMAIL || 'admin.worksphere@gmail.com';
  const password = process.env.DEV_ADMIN_PASSWORD || 'Admin@123';
  const passwordHash = await bcrypt.hash(password, 12);

  await User.findOneAndUpdate(
    { email },
    {
      $set: {
        firstName: 'System',
        lastName: 'Admin',
        email,
        passwordHash,
        roles: [superAdminRole._id],
        isActive: true,
      },
    },
    { upsert: true, returnDocument: 'after' }
  );

  console.log(`[Seed:Dev] Super Admin ready (${email})`);
  await disconnectDatabase();
};

seedDevAdmin().catch(async (error) => {
  console.error('[Seed:Dev] Failed:', error);
  await disconnectDatabase();
  process.exit(1);
});
