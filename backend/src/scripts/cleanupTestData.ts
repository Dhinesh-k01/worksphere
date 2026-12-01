import path from 'node:path';
import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { env } from '../config/env.js';
import {
  ActiveTimer,
  AuditLog,
  Client,
  Conversation,
  ConversationMember,
  EmployeeLeaveBalance,
  EodReport,
  LeaveBalanceTransaction,
  LeaveRequest,
  Meeting,
  Message,
  MessageReaction,
  Notification,
  OrganizationalEvent,
  Project,
  ProjectAssignment,
  ProjectDocument,
  ProjectFolder,
  ProjectMilestone,
  Reimbursement,
  Reminder,
  Task,
  Ticket,
  TimeEntry,
  Timesheet,
  User,
} from '../models/index.js';
import { assertNonProductionEnvironment, TEST_SEED_TAG } from './seedTestData.js';

export async function runTestDataCleanup() {
  assertNonProductionEnvironment(env.nodeEnv);

  const testProjects = await Project.find({
    code: { $in: ['PRJ-HRMS', 'PRJ-PORTAL', 'PRJ-WFM', 'PRJ-QA'] },
  })
    .select('_id')
    .lean();
  const projectIds = testProjects.map((p) => p._id);

  const conversations = await Conversation.find({ projectId: { $in: projectIds } })
    .select('_id')
    .lean();
  const convIds = conversations.map((c) => c._id);
  const messages = await Message.find({ conversationId: { $in: convIds } })
    .select('_id')
    .lean();
  const msgIds = messages.map((m) => m._id);

  await MessageReaction.deleteMany({ messageId: { $in: msgIds } });
  await Message.deleteMany({ conversationId: { $in: convIds } });
  await ConversationMember.deleteMany({ conversationId: { $in: convIds } });
  await Conversation.deleteMany({ _id: { $in: convIds } });

  await Meeting.deleteMany({ 'history.note': TEST_SEED_TAG });
  await ProjectDocument.deleteMany({ projectId: { $in: projectIds } });
  await ProjectFolder.deleteMany({ projectId: { $in: projectIds } });
  await ProjectMilestone.deleteMany({ projectId: { $in: projectIds } });
  await ProjectAssignment.deleteMany({ projectId: { $in: projectIds } });
  await Task.deleteMany({ projectId: { $in: projectIds } });
  await Ticket.deleteMany({ ticketId: { $regex: /^TK-TEST-/ } });
  await ActiveTimer.deleteMany({ clientRequestId: /^ws-test-/ });
  await Timesheet.deleteMany({ notes: TEST_SEED_TAG });
  await TimeEntry.deleteMany({ clientRequestId: /^ws-te-/ });
  await Reimbursement.deleteMany({ reimbursementId: { $regex: /^RMB-TEST-/ } });
  await OrganizationalEvent.deleteMany({ eventId: { $regex: /^EVT-TEST-/ } });
  await Notification.deleteMany({ dedupeKey: { $regex: /^ws-test-/ } });
  await Reminder.deleteMany({ title: 'Review HRMS Sprint 4 Demo Agenda' });
  await EodReport.deleteMany({ 'employeeSnapshot.employeeCode': { $in: ['IV-1200', 'IV-1201', 'IV-1202', 'IV-1203', 'IV-1204'] } });
  await LeaveRequest.deleteMany({ reason: { $regex: TEST_SEED_TAG } });
  await LeaveBalanceTransaction.deleteMany({ idempotencyKey: { $regex: /^ws-test-/ } });
  await EmployeeLeaveBalance.deleteMany({ usedDays: 0, pendingDays: 0 });
  await Project.deleteMany({ _id: { $in: projectIds } });
  await Client.deleteMany({ clientId: { $regex: /^CL-TEST-/ } });
  await User.deleteMany({ email: { $regex: /-test\.example$/ } });
  await AuditLog.deleteMany({ 'metadata.seedTag': TEST_SEED_TAG });

  return { cleaned: true, tag: TEST_SEED_TAG };
}

const isMainModule =
  process.argv[1] &&
  path.resolve(process.argv[1]).toLowerCase() === path.resolve(__filename).toLowerCase();

if (isMainModule) {
  connectDatabase()
    .then(async () => {
      const res = await runTestDataCleanup();
      console.log('Test data cleanup completed:', res);
    })
    .catch((err) => {
      console.error('Test data cleanup failed:', err instanceof Error ? err.message : err);
      process.exitCode = 1;
    })
    .finally(() => disconnectDatabase());
}
