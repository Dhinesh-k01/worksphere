/**
 * Sets the default password (DEFAULT_USER_PASSWORD, "Test@123" by default) on
 * every account EXCEPT Super Admins, marks them mustChangePassword, and signs
 * them out of existing sessions. Also creates logins for employees that have
 * none, so every employee can sign in.
 *
 * Usage:
 *   npm run db:reset-default-passwords -- --dry-run   # report only
 *   npm run db:reset-default-passwords                # apply
 */
import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { env } from '../config/env.js';
import { AuditLog, Employee, RefreshToken, Role, User } from '../models/index.js';
import { accountService } from '../services/account.service.js';
import { withTransaction } from '../utils/transaction.js';

const dryRun = process.argv.includes('--dry-run');

const run = async () => {
  await connectDatabase();

  const superAdmin = await Role.findOne({ slug: 'super_admin' }, { _id: 1 }).lean();
  if (!superAdmin) throw new Error('super_admin role not found');

  const targets = await User.find({ roles: { $ne: superAdmin._id } }, { email: 1 }).lean();
  const skipped = await User.find({ roles: superAdmin._id }, { email: 1 }).lean();
  const withoutLogin = await Employee.find(
    { $or: [{ userId: { $exists: false } }, { userId: null }] },
    { email: 1, firstName: 1, lastName: 1, employmentStatus: 1 }
  ).lean();

  console.log(`[Passwords] Super Admin accounts left unchanged: ${skipped.length}`);
  skipped.forEach((u) => console.log(`   - ${u.email}`));
  console.log(`[Passwords] Accounts to reset to the default password: ${targets.length}`);
  targets.forEach((u) => console.log(`   - ${u.email}`));
  console.log(`[Passwords] Employees without a login (account will be created): ${withoutLogin.length}`);
  withoutLogin.forEach((e) => console.log(`   - ${e.email} (${e.employmentStatus})`));

  if (dryRun) {
    console.log('[Passwords] Dry run — nothing changed.');
    await disconnectDatabase();
    return;
  }

  const passwordHash = await accountService.hashDefaultPassword();

  if (targets.length > 0) {
    const ids = targets.map((u) => u._id);
    await User.updateMany(
      { _id: { $in: ids } },
      { $set: { passwordHash, mustChangePassword: true } }
    );
    // Sign everyone out so the old password's sessions stop working.
    await RefreshToken.updateMany(
      { userId: { $in: ids }, isRevoked: false },
      { $set: { isRevoked: true, revokedAt: new Date() } }
    );
  }

  let created = 0;
  let linked = 0;
  const failures: string[] = [];
  for (const emp of withoutLogin) {
    try {
      const result = await withTransaction((session) =>
        accountService.provisionForEmployee(emp, session, passwordHash)
      );
      if (result.created) created += 1;
      if (result.linked) {
        linked += 1;
        // A linked self-registered account also gets the default password.
        await User.updateOne({ _id: result.userId }, { $set: { passwordHash, mustChangePassword: true } });
      }
    } catch (err) {
      failures.push(`${emp.email}: ${(err as Error).message}`);
    }
  }

  await AuditLog.create({
    action: 'users.default_password_reset',
    entityType: 'User',
    metadata: { reset: targets.length, created, linked, failures: failures.length, excludedSuperAdmins: skipped.length },
  });

  console.log(
    `[Passwords] Done. Reset ${targets.length}, created ${created} new login(s), linked ${linked}. ` +
      `Default password: ${env.defaultUserPassword}. Users must change it at first login.`
  );
  failures.forEach((f) => console.warn(`   ! ${f}`));
  await disconnectDatabase();
};

run().catch(async (error) => {
  console.error('[Passwords] Failed:', error);
  await disconnectDatabase();
  process.exit(1);
});
