import { connectDatabase, disconnectDatabase } from '../config/database.js';
import {
  AppSetting,
  AttendanceReminder,
  Conversation,
  ConversationMember,
  EodReport,
  LeaveBalanceTransaction,
  Message,
  SchedulerRun,
  TaskStatusHistory,
  Attendance,
  AuditLog,
  Department,
  Employee,
  EmployeeLeaveBalance,
  LeaveRequest,
  LeaveType,
  Notification,
  Permission,
  Project,
  RefreshToken,
  Role,
  Task,
  TaskAttachment,
  TaskComment,
  User,
} from '../models/index.js';

const syncAllIndexes = async () => {
  await connectDatabase();

  const models = [
    Permission,
    Role,
    User,
    RefreshToken,
    Department,
    Employee,
    Project,
    Task,
    TaskComment,
    TaskAttachment,
    Attendance,
    LeaveType,
    EmployeeLeaveBalance,
    LeaveRequest,
    Notification,
    AuditLog,
    LeaveBalanceTransaction,
    TaskStatusHistory,
    Conversation,
    ConversationMember,
    Message,
    EodReport,
    AttendanceReminder,
    AppSetting,
    SchedulerRun,
  ];

  for (const m of models) {
    await m.syncIndexes();
    console.log(`[Indexes] Synced indexes for collection "${m.collection.name}"`);
  }

  await disconnectDatabase();
};

syncAllIndexes().catch(async (error) => {
  console.error('[Indexes] Sync failed:', error);
  await disconnectDatabase();
  process.exit(1);
});
