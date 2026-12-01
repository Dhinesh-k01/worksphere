import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { Role, User } from '../models/index.js';

export interface MigrationAuditReport {
  totalUsersScanned: number;
  statusBackfilled: number;
  duplicateEmails: string[];
  unlinkedInternalUsers: Array<{ userId: string; email: string }>;
  invalidRoleUsers: Array<{ userId: string; email: string }>;
}

export const reconcileUserRecords = (
  users: Array<{
    _id: unknown;
    email: string;
    status?: string;
    isActive?: boolean;
    employeeId?: unknown;
    clientId?: unknown;
    roles?: unknown[];
  }>,
  validRoleIds: Set<string>
): Omit<MigrationAuditReport, 'statusBackfilled'> => {
  const emailCounts = new Map<string, number>();
  const unlinkedInternalUsers: Array<{ userId: string; email: string }> = [];
  const invalidRoleUsers: Array<{ userId: string; email: string }> = [];

  for (const user of users) {
    const normalized = String(user.email || '').trim().toLowerCase();
    emailCounts.set(normalized, (emailCounts.get(normalized) ?? 0) + 1);

    const hasRoles = Array.isArray(user.roles) && user.roles.length > 0;
    const allRolesValid =
      hasRoles && user.roles!.every((r) => validRoleIds.has(String(r)));
    if (!allRolesValid) {
      invalidRoleUsers.push({ userId: String(user._id), email: normalized });
    }

    if (!user.employeeId && !user.clientId) {
      unlinkedInternalUsers.push({ userId: String(user._id), email: normalized });
    }
  }

  const duplicateEmails = Array.from(emailCounts.entries())
    .filter(([, count]) => count > 1)
    .map(([email]) => email);

  return {
    totalUsersScanned: users.length,
    duplicateEmails,
    unlinkedInternalUsers,
    invalidRoleUsers,
  };
};

export const runInviteStatusMigration = async (): Promise<MigrationAuditReport> => {
  const [users, roles] = await Promise.all([
    User.find({})
      .select('_id email status isActive employeeId clientId roles')
      .lean(),
    Role.find({ isActive: true }).select('_id').lean(),
  ]);

  const validRoleIds = new Set(roles.map((r) => String(r._id)));
  let statusBackfilled = 0;

  for (const user of users) {
    if (!user.status) {
      const nextStatus = user.isActive ? 'active' : 'disabled';
      await User.updateOne({ _id: user._id }, { $set: { status: nextStatus } });
      statusBackfilled += 1;
    }
  }

  const analysis = reconcileUserRecords(users, validRoleIds);
  return {
    ...analysis,
    statusBackfilled,
  };
};

const runCli = async () => {
  await connectDatabase();
  try {
    const report = await runInviteStatusMigration();
    console.log('[migrate:invites] Reconciliation summary:', JSON.stringify(report, null, 2));
  } finally {
    await disconnectDatabase();
  }
};

if (process.argv[1]?.includes('migrateInviteStatus')) {
  runCli().catch((err) => {
    console.error('[migrate:invites] Failed:', (err as Error).message);
    process.exit(1);
  });
}
