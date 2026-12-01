import bcrypt from 'bcryptjs';
import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { Role, User } from '../models/index.js';

const BCRYPT_ROUNDS = 12;

export interface SeedAdminDeps {
  findSuperAdminRole: () => Promise<{ _id: unknown } | null>;
  findExistingAdmin: (roleId: unknown, email: string) => Promise<{ _id: unknown; email: string } | null>;
  createAdminUser: (data: {
    email: string;
    passwordHash: string;
    firstName: string;
    lastName: string;
    roles: unknown[];
    status: 'active';
    isActive: boolean;
    mustChangePassword: boolean;
  }) => Promise<{ _id: unknown; email: string }>;
}

export const seedInitialAdmin = async (
  envVars: NodeJS.ProcessEnv = process.env,
  deps?: SeedAdminDeps
): Promise<{ created: boolean; reason: string; email?: string }> => {
  const rawEmail = envVars.SUPER_ADMIN_EMAIL || envVars.ADMIN_EMAIL;
  const rawPassword = envVars.SUPER_ADMIN_PASSWORD || envVars.ADMIN_PASSWORD;
  const firstName = (envVars.SUPER_ADMIN_FIRST_NAME || 'Super').trim();
  const lastName = (envVars.SUPER_ADMIN_LAST_NAME || 'Admin').trim();

  if (!rawEmail || !rawPassword) {
    throw new Error(
      'SUPER_ADMIN_EMAIL (or ADMIN_EMAIL) and SUPER_ADMIN_PASSWORD (or ADMIN_PASSWORD) must be set in environment variables.'
    );
  }

  if (rawPassword.length < 8) {
    throw new Error('SUPER_ADMIN_PASSWORD must be at least 8 characters long.');
  }

  const email = rawEmail.trim().toLowerCase();

  const resolvedDeps: SeedAdminDeps = deps ?? {
    findSuperAdminRole: () => Role.findOne({ slug: 'super_admin', isActive: true }).lean(),
    findExistingAdmin: (roleId, targetEmail) =>
      User.findOne({
        $or: [{ roles: roleId as never }, { email: targetEmail }],
      })
        .select('_id email')
        .lean(),
    createAdminUser: (data) => User.create(data as never),
  };

  const role = await resolvedDeps.findSuperAdminRole();
  if (!role) {
    throw new Error('super_admin role not found. Run `npm run db:seed` first.');
  }

  const existing = await resolvedDeps.findExistingAdmin(role._id, email);
  if (existing) {
    return {
      created: false,
      reason: 'already_exists',
      email: existing.email,
    };
  }

  const passwordHash = await bcrypt.hash(rawPassword, BCRYPT_ROUNDS);
  const created = await resolvedDeps.createAdminUser({
    email,
    passwordHash,
    firstName,
    lastName,
    roles: [role._id],
    status: 'active',
    isActive: true,
    mustChangePassword: false,
  });

  return {
    created: true,
    reason: 'seeded',
    email: created.email,
  };
};

const runCli = async () => {
  await connectDatabase();
  try {
    const result = await seedInitialAdmin(process.env);
    if (result.created) {
      console.log(`[seed:admin] Created initial Super Admin account for ${result.email}`);
    } else {
      console.log(
        `[seed:admin] Super Admin already exists (${result.email}); no changes made.`
      );
    }
  } finally {
    await disconnectDatabase();
  }
};

if (process.argv[1]?.includes('seedAdmin')) {
  runCli().catch((err) => {
    console.error('[seed:admin] Failed:', (err as Error).message);
    process.exit(1);
  });
}
