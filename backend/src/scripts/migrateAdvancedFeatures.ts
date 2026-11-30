/**
 * Idempotent, non-destructive migration for the advanced feature set.
 * Safe to run repeatedly against an existing database:
 *  - upserts the new permissions,
 *  - ADDS ($addToSet) new permissions / menu keys to existing roles
 *    (custom edits to those roles are preserved),
 *  - creates Team Leader / Director / Managing Director roles if missing,
 *  - adds the hourly Permission leave type if missing and backfills units,
 *  - writes an initial status-history entry for tasks that have none,
 *  - syncs indexes for new and changed collections.
 *
 * Usage: npm run db:migrate:advanced
 */
import { connectDatabase, disconnectDatabase } from '../config/database.js';
import {
  ADVANCED_PERMISSION_DEFINITIONS,
  ADVANCED_ROLE_DEFINITIONS,
  ADVANCED_ROLE_GRANTS,
  PERMISSIONS,
  PERMISSION_LEAVE_TYPE,
} from '../config/permissions.js';
import {
  AppSetting,
  AttendanceReminder,
  Conversation,
  ConversationMember,
  Employee,
  EmployeeLeaveBalance,
  EodReport,
  LeaveBalanceTransaction,
  LeaveRequest,
  LeaveType,
  Message,
  Notification,
  Permission,
  Project,
  Role,
  SchedulerRun,
  Task,
  TaskStatusHistory,
  User,
} from '../models/index.js';

const migrate = async () => {
  await connectDatabase();

  // 1. Permissions
  await Permission.bulkWrite(
    ADVANCED_PERMISSION_DEFINITIONS.map((perm) => ({
      updateOne: { filter: { key: perm.key }, update: { $set: { ...perm, isActive: true } }, upsert: true },
    }))
  );
  const allPermissions = await Permission.find({}).lean();
  const permId = new Map(allPermissions.map((p) => [p.key, p._id]));
  const ids = (keys: string[]) => keys.map((k) => permId.get(k)).filter(Boolean);
  console.log(`[Migrate] Upserted ${ADVANCED_PERMISSION_DEFINITIONS.length} permissions.`);

  // 2. Grants to existing system roles (additive)
  for (const [slug, grant] of Object.entries(ADVANCED_ROLE_GRANTS)) {
    const res = await Role.updateOne(
      { slug },
      {
        $addToSet: {
          permissions: { $each: ids(grant.permissions) },
          menuKeys: { $each: grant.menuKeys },
        },
      }
    );
    console.log(`[Migrate] Role "${slug}": ${res.matchedCount ? 'updated' : 'not found (skipped)'}`);
  }

  // Custom roles: whoever could update tasks may now move them (with a reason);
  // whoever could read tasks may read history; check-in users may read own EOD.
  const derive = async (fromKey: string, toKeys: string[], menuKeys: string[] = []) => {
    const from = permId.get(fromKey);
    if (!from) return;
    await Role.updateMany(
      { permissions: from },
      { $addToSet: { permissions: { $each: ids(toKeys) }, menuKeys: { $each: menuKeys } } }
    );
  };
  await derive('task.update', [PERMISSIONS.TASK_STATUS_UPDATE]);
  await derive('task.read', [PERMISSIONS.TASK_HISTORY_READ, PERMISSIONS.CHAT_TASK], ['chat']);
  await derive('project.read', [PERMISSIONS.CHAT_PROJECT], ['chat']);
  await derive('attendance.checkin', [PERMISSIONS.EOD_READ], ['eod']);

  // 3. New roles (created only if missing)
  for (const def of ADVANCED_ROLE_DEFINITIONS) {
    const res = await Role.updateOne(
      { slug: def.slug },
      {
        $setOnInsert: {
          name: def.name,
          slug: def.slug,
          description: def.description,
          permissions: ids(def.permissionKeys),
          menuKeys: def.menuKeys,
          isSystem: def.isSystem,
          isActive: true,
        },
      },
      { upsert: true }
    );
    console.log(`[Migrate] Role "${def.slug}": ${res.upsertedCount ? 'created' : 'already exists'}`);
  }

  // 4. Leave types & balances
  await LeaveType.updateMany({ unit: { $exists: false } }, { $set: { unit: 'days' } });
  await LeaveType.updateMany(
    { allowNegativeBalance: { $exists: false } },
    { $set: { allowNegativeBalance: false } }
  );
  const permType = await LeaveType.updateOne(
    { code: PERMISSION_LEAVE_TYPE.code },
    { $setOnInsert: { ...PERMISSION_LEAVE_TYPE, isActive: true } },
    { upsert: true }
  );
  console.log(
    `[Migrate] Permission leave type: ${permType.upsertedCount ? 'created' : 'already exists'}`
  );

  const types = await LeaveType.find({}, { unit: 1 }).lean();
  for (const t of types) {
    await EmployeeLeaveBalance.updateMany(
      { leaveTypeId: t._id, unit: { $exists: false } },
      { $set: { unit: t.unit ?? 'days' } }
    );
  }
  await EmployeeLeaveBalance.updateMany(
    { carryForwardDays: { $exists: false } },
    { $set: { carryForwardDays: 0 } }
  );
  await EmployeeLeaveBalance.updateMany({ version: { $exists: false } }, { $set: { version: 0 } });
  await LeaveRequest.updateMany({ unit: { $exists: false } }, { $set: { unit: 'days' } });
  const noYear = await LeaveRequest.find({ balanceYear: { $exists: false } }, { startDate: 1 }).lean();
  if (noYear.length > 0) {
    await LeaveRequest.bulkWrite(
      noYear.map((r) => ({
        updateOne: {
          filter: { _id: r._id },
          update: { $set: { balanceYear: new Date(r.startDate).getUTCFullYear() } },
        },
      }))
    );
  }
  console.log(`[Migrate] Backfilled leave units / years (${noYear.length} requests).`);

  // 5. Baseline status history for existing tasks
  const fallbackUser =
    (await User.findOne({ roles: (await Role.findOne({ slug: 'super_admin' }))?._id }, { _id: 1 }).lean()) ??
    (await User.findOne({}, { _id: 1 }).lean());
  const tasksWithHistory = new Set(
    (await TaskStatusHistory.distinct('taskId')).map((id) => String(id))
  );
  const tasks = await Task.find({}, { projectId: 1, status: 1, reporterId: 1, createdAt: 1 }).lean();
  const missing = tasks.filter((t) => !tasksWithHistory.has(String(t._id)));
  let baselined = 0;
  for (const t of missing) {
    const reporter = t.reporterId
      ? await Employee.findById(t.reporterId, { userId: 1, email: 1 }).lean()
      : null;
    const reporterUser = reporter?.userId
      ? { _id: reporter.userId }
      : reporter?.email
        ? await User.findOne({ email: reporter.email }, { _id: 1 }).lean()
        : null;
    const changedBy = reporterUser?._id ?? fallbackUser?._id;
    if (!changedBy) continue;
    await TaskStatusHistory.create({
      taskId: t._id,
      projectId: t.projectId,
      changedByUserId: changedBy,
      previousStatus: null,
      newStatus: t.status,
      reason: 'Status recorded when history tracking was enabled',
      changedAt: t.createdAt ?? new Date(),
      additionalMetadata: { source: 'migration_baseline' },
    });
    baselined += 1;
  }
  console.log(`[Migrate] Baseline history written for ${baselined} task(s).`);

  // 6. Indexes
  for (const m of [
    Notification,
    Project,
    Task,
    LeaveType,
    LeaveRequest,
    EmployeeLeaveBalance,
    LeaveBalanceTransaction,
    TaskStatusHistory,
    Conversation,
    ConversationMember,
    Message,
    EodReport,
    AttendanceReminder,
    AppSetting,
    SchedulerRun,
  ]) {
    await m.syncIndexes();
  }
  console.log('[Migrate] Indexes synced.');

  await disconnectDatabase();
};

migrate().catch(async (error) => {
  console.error('[Migrate] Failed:', error);
  await disconnectDatabase();
  process.exit(1);
});
