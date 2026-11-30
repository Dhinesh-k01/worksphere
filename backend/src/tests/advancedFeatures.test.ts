import bcrypt from 'bcryptjs';
import { Types } from 'mongoose';
import request from 'supertest';
import app from '../app.js';
import { flushInProcessJobs } from '../jobs/dispatcher.js';
import {
  Attendance,
  AttendanceReminder,
  Conversation,
  ConversationMember,
  Department,
  Employee,
  EmployeeLeaveBalance,
  EodReport,
  LeaveBalanceTransaction,
  LeaveRequest,
  LeaveType,
  Message,
  Notification,
  Project,
  Role,
  Task,
  TaskStatusHistory,
  User,
} from '../models/index.js';
import { attendanceReminderService } from '../services/attendanceReminder.service.js';
import { eodService } from '../services/eod.service.js';
import { DEFAULT_ATTENDANCE_SETTINGS } from '../services/settings.service.js';
import { getOrgDateKey, getOrgTimeParts, orgLocalToUtc } from '../utils/orgTime.js';
import { setupTestDb, teardownTestDb } from './helpers/testSetup.js';

/**
 * End-to-end coverage of the advanced feature set against the configured
 * MongoDB (transactions require a replica set, e.g. Atlas).
 *
 * Actors:
 *  - manager  (Project Manager role) — manages the project, approves leave
 *  - worker   (Employee role)        — project member and task assignee
 *  - outsider (Employee role)        — NOT a member of the project
 */
describe('Advanced features: leave balances, task transitions, chat, EOD, reminders', () => {
  const suffix = `${Date.now().toString().slice(-6)}${Math.floor(Math.random() * 90 + 10)}`;
  const password = 'Jest@Pass123';
  const ids = {
    dept: '',
    project: '',
    task: '',
    users: [] as string[],
    employees: [] as string[],
  };
  const actors: Record<'manager' | 'worker' | 'outsider', { token: string; userId: string; employeeId: string }> = {
    manager: { token: '', userId: '', employeeId: '' },
    worker: { token: '', userId: '', employeeId: '' },
    outsider: { token: '', userId: '', employeeId: '' },
  };

  const api = (who: keyof typeof actors) => ({
    get: (url: string) => request(app).get(url).set('Authorization', `Bearer ${actors[who].token}`),
    post: (url: string, body: object = {}) =>
      request(app).post(url).set('Authorization', `Bearer ${actors[who].token}`).send(body),
    patch: (url: string, body: object = {}) =>
      request(app).patch(url).set('Authorization', `Bearer ${actors[who].token}`).send(body),
  });

  const createActor = async (key: keyof typeof actors, roleSlug: string, designation: string) => {
    const role = await Role.findOne({ slug: roleSlug });
    if (!role) throw new Error(`Role ${roleSlug} missing — run npm run db:migrate:advanced`);
    const email = `jest.adv.${key}.${suffix}@worksphere.local`;
    const employee = await Employee.create({
      employeeCode: `JADV-${key.slice(0, 3).toUpperCase()}-${suffix}`,
      firstName: `Jest${key[0].toUpperCase()}${key.slice(1)}`,
      lastName: 'Adv',
      email,
      phone: `98${suffix.slice(0, 8).padEnd(8, '0')}`,
      departmentId: ids.dept,
      designation,
      joiningDate: new Date('2025-01-01'),
    });
    const user = await User.create({
      email,
      passwordHash: await bcrypt.hash(password, 10),
      firstName: employee.firstName,
      lastName: 'Adv',
      roles: [role._id],
      employeeId: employee._id,
      isActive: true,
    });
    employee.userId = user._id as Types.ObjectId;
    await employee.save();
    ids.users.push(String(user._id));
    ids.employees.push(String(employee._id));

    const login = await request(app).post('/api/v1/auth/login').send({ email, password });
    expect(login.status).toBe(200);
    actors[key] = {
      token: login.body.data.accessToken,
      userId: String(user._id),
      employeeId: String(employee._id),
    };
  };

  const leaveType = async (code: string) => {
    const lt = await LeaveType.findOne({ code }).lean();
    if (!lt) throw new Error(`Leave type ${code} missing — run npm run db:migrate:advanced`);
    return String(lt._id);
  };

  const balanceOf = async (who: keyof typeof actors, code: string, year = 2027) => {
    const res = await api(who).get(`/api/v1/leave/employees/${actors[who].employeeId}/balances?year=${year}`);
    expect(res.status).toBe(200);
    return res.body.data.find((b: { leaveTypeId: { code: string } }) => b.leaveTypeId.code === code);
  };

  beforeAll(async () => {
    await setupTestDb();
    const dept = await Department.create({ name: `Jest Adv Dept ${suffix}`, code: `JADV${suffix}` });
    ids.dept = String(dept._id);
    await createActor('manager', 'project_manager', 'Project Manager');
    await createActor('worker', 'employee', 'Software Engineer');
    await createActor('outsider', 'employee', 'QA Engineer');
    // Worker reports to the manager (reporting hierarchy for EOD recipients).
    await Employee.updateOne(
      { _id: actors.worker.employeeId },
      { $set: { reportingManagerId: actors.manager.employeeId } }
    );
  });

  afterAll(async () => {
    await flushInProcessJobs();
    const employeeIds = ids.employees.map((id) => new Types.ObjectId(id));
    const userIds = ids.users.map((id) => new Types.ObjectId(id));
    // Guard every project-scoped delete: an empty filter would match everything.
    if (ids.project) {
      const projectId = new Types.ObjectId(ids.project);
      const conversations = await Conversation.find({ projectId }, { _id: 1 }).lean();
      const conversationIds = conversations.map((c) => c._id);
      await Promise.all([
        Message.deleteMany({ conversationId: { $in: conversationIds } }),
        ConversationMember.deleteMany({ conversationId: { $in: conversationIds } }),
        Conversation.deleteMany({ _id: { $in: conversationIds } }),
        // History is append-only in the app; tests clean up via the raw collection.
        TaskStatusHistory.collection.deleteMany({ projectId }),
        Task.deleteMany({ projectId }),
        Project.deleteOne({ _id: projectId }),
      ]);
    }
    await Promise.all([
      LeaveRequest.deleteMany({ employeeId: { $in: employeeIds } }),
      EmployeeLeaveBalance.deleteMany({ employeeId: { $in: employeeIds } }),
      LeaveBalanceTransaction.deleteMany({ employeeId: { $in: employeeIds } }),
      Attendance.deleteMany({ employeeId: { $in: employeeIds } }),
      AttendanceReminder.deleteMany({ employeeId: { $in: employeeIds } }),
      EodReport.deleteMany({ employeeId: { $in: employeeIds } }),
      Notification.deleteMany({ recipientUserId: { $in: userIds } }),
    ]);
    await User.deleteMany({ _id: { $in: userIds } });
    await Employee.deleteMany({ _id: { $in: employeeIds } });
    await Department.deleteOne({ _id: ids.dept });
    await teardownTestDb();
  });

  // ---------------------------------------------------------------- Leave
  describe('Leave balance management', () => {
    it('exposes balances for every leave type including hourly Permission', async () => {
      const permission = await balanceOf('worker', 'PERMISSION');
      expect(permission.unit).toBe('hours');
      const casual = await balanceOf('worker', 'CASUAL');
      expect(casual.unit).toBe('days');
      expect(casual.available).toBe(casual.allocated + casual.carryForward - casual.used);
    });

    it('tracks pending separately, deducts only on approval and prevents duplicate deductions', async () => {
      const casualId = await leaveType('CASUAL');
      const before = await balanceOf('worker', 'CASUAL');

      const submit = await api('worker').post('/api/v1/leave/requests', {
        leaveTypeId: casualId,
        startDate: '2027-03-10',
        endDate: '2027-03-11',
        reason: 'Family function (jest)',
      });
      expect(submit.status).toBe(201);
      const requestId = submit.body.data._id;

      const pending = await balanceOf('worker', 'CASUAL');
      expect(pending.pending).toBe(before.pending + 2);
      expect(pending.used).toBe(before.used); // submission does not deduct
      expect(pending.available).toBe(before.available);

      const approve = await api('manager').patch(`/api/v1/leave/requests/${requestId}/approve`, {
        comment: 'Enjoy',
      });
      expect(approve.status).toBe(200);
      expect(approve.body.data.status).toBe('approved');

      const approved = await balanceOf('worker', 'CASUAL');
      expect(approved.used).toBe(before.used + 2);
      expect(approved.pending).toBe(before.pending);
      expect(approved.available).toBe(before.available - 2);

      const again = await api('manager').patch(`/api/v1/leave/requests/${requestId}/approve`, {});
      expect(again.status).toBe(409);
      const deductions = await LeaveBalanceTransaction.countDocuments({
        leaveRequestId: requestId,
        type: 'deduct',
      });
      expect(deductions).toBe(1);
      expect((await balanceOf('worker', 'CASUAL')).used).toBe(before.used + 2);

      // Approved leave in the future can be cancelled; the balance is restored.
      const cancel = await api('worker').patch(`/api/v1/leave/requests/${requestId}/cancel`, {
        reason: 'Plans changed',
      });
      expect(cancel.status).toBe(200);
      const restored = await balanceOf('worker', 'CASUAL');
      expect(restored.used).toBe(before.used);
      expect(restored.available).toBe(before.available);
    });

    it('handles annual and sick leave, rejection releases pending without deduction', async () => {
      const annual = await api('worker').post('/api/v1/leave/requests', {
        leaveTypeId: await leaveType('ANNUAL'),
        startDate: '2027-05-03',
        endDate: '2027-05-05',
        reason: 'Vacation (jest)',
      });
      expect(annual.status).toBe(201);
      expect(annual.body.data.totalDays).toBe(3);

      const sickBefore = await balanceOf('worker', 'SICK');
      const sick = await api('worker').post('/api/v1/leave/requests', {
        leaveTypeId: await leaveType('SICK'),
        startDate: '2027-06-01',
        endDate: '2027-06-01',
        reason: 'Medical appointment (jest)',
      });
      expect(sick.status).toBe(201);
      const reject = await api('manager').patch(`/api/v1/leave/requests/${sick.body.data._id}/reject`, {
        comment: 'Please reschedule',
      });
      expect(reject.status).toBe(200);
      const sickAfter = await balanceOf('worker', 'SICK');
      expect(sickAfter.used).toBe(sickBefore.used);
      expect(sickAfter.pending).toBe(sickBefore.pending);
      expect(sickAfter.available).toBe(sickBefore.available);
    });

    it('supports hourly permission with time-window overlap checks and one approval under concurrency', async () => {
      const permissionId = await leaveType('PERMISSION');
      const before = await balanceOf('worker', 'PERMISSION');
      const first = await api('worker').post('/api/v1/leave/requests', {
        leaveTypeId: permissionId,
        startDate: '2027-04-12',
        startTime: '10:00',
        endTime: '12:00',
        reason: 'Bank visit (jest)',
      });
      expect(first.status).toBe(201);
      expect(first.body.data.unit).toBe('hours');
      expect(first.body.data.totalHours).toBe(2);

      const overlap = await api('worker').post('/api/v1/leave/requests', {
        leaveTypeId: permissionId,
        startDate: '2027-04-12',
        startTime: '11:00',
        endTime: '13:00',
        reason: 'Overlapping permission',
      });
      expect(overlap.status).toBe(409);

      const id = first.body.data._id;
      const [a, b] = await Promise.all([
        api('manager').patch(`/api/v1/leave/requests/${id}/approve`, {}),
        api('manager').patch(`/api/v1/leave/requests/${id}/approve`, {}),
      ]);
      expect([a.status, b.status].sort()).toEqual([200, 409]);
      const after = await balanceOf('worker', 'PERMISSION');
      expect(after.used).toBe(before.used + 2);
      expect(after.pending).toBe(before.pending);
    });

    it('enforces leave visibility and self-approval rules', async () => {
      const forbidden = await api('outsider').get(
        `/api/v1/leave/employees/${actors.worker.employeeId}/balances`
      );
      expect(forbidden.status).toBe(403);

      const history = await api('manager').get(
        `/api/v1/leave/employees/${actors.worker.employeeId}/history?year=2027`
      );
      expect(history.status).toBe(200);
      expect(history.body.meta.totalItems).toBeGreaterThanOrEqual(4);

      const own = await api('manager').post('/api/v1/leave/requests', {
        leaveTypeId: await leaveType('CASUAL'),
        startDate: '2027-07-01',
        endDate: '2027-07-01',
        reason: 'Personal errand (jest)',
      });
      expect(own.status).toBe(201);
      const selfApprove = await api('manager').patch(
        `/api/v1/leave/requests/${own.body.data._id}/approve`,
        {}
      );
      expect(selfApprove.status).toBe(403);
    });
  });

  // ---------------------------------------------------------------- Tasks
  describe('Task transitions, history and assignment notifications', () => {
    it('creates a project & task and notifies the assignee with task details', async () => {
      const project = await api('manager').post('/api/v1/projects', {
        name: `Jest Adv Project ${suffix}`,
        code: `JADVP${suffix}`,
        managerId: actors.manager.employeeId,
        memberIds: [actors.worker.employeeId],
        startDate: '2026-01-01',
        status: 'active',
      });
      expect(project.status).toBe(201);
      ids.project = project.body.data._id;

      const task = await api('manager').post('/api/v1/tasks', {
        title: `Implement Employee Dashboard ${suffix}`,
        projectId: ids.project,
        assigneeId: actors.worker.employeeId,
        priority: 'high',
        dueDate: '2027-01-15',
      });
      expect(task.status).toBe(201);
      ids.task = task.body.data._id;

      const notifs = await api('worker').get('/api/v1/notifications?type=task_assigned');
      expect(notifs.status).toBe(200);
      const n = notifs.body.data.find((x: { entityId: string }) => x.entityId === ids.task);
      expect(n).toBeDefined();
      expect(n.title).toBe('New Task Assigned');
      expect(n.actionUrl).toBe(`/tasks/${ids.task}`);
      expect(n.metadata.projectName).toContain('Jest Adv Project');
      expect(n.metadata.priority).toBe('high');
      expect(n.metadata.assignedByName).toContain('JestManager');
    });

    it('requires a valid reason for every transition and blocks bypasses', async () => {
      const url = `/api/v1/tasks/${ids.task}/status`;
      expect((await api('worker').patch(url, { status: 'in_progress' })).status).toBe(400);
      expect((await api('worker').patch(url, { status: 'in_progress', reason: 'short' })).status).toBe(400);
      expect(
        (await api('worker').patch(`/api/v1/tasks/${ids.task}`, { status: 'in_progress' })).status
      ).toBe(400);
      const stale = await api('worker').patch(url, {
        status: 'in_progress',
        reason: 'Started the implementation work',
        expectedStatus: 'in_review',
      });
      expect(stale.status).toBe(409);
    });

    it('applies transition permissions and preserves the complete history including reopen', async () => {
      const url = `/api/v1/tasks/${ids.task}/status`;
      const step = async (who: keyof typeof actors, status: string, reason: string) =>
        api(who).patch(url, { status, reason });

      expect((await step('worker', 'in_progress', 'Started the implementation work')).status).toBe(200);
      expect((await step('worker', 'in_review', 'Development completed, ready for review')).status).toBe(200);
      // Assignee without task.status.complete cannot complete; the manager can.
      expect((await step('worker', 'completed', 'I think this is finished')).status).toBe(403);
      expect((await step('manager', 'completed', 'Verified successfully by manager')).status).toBe(200);
      // Reopening a completed task also needs a reason.
      expect((await step('worker', 'in_progress', '')).status).toBe(400);
      expect(
        (await step('worker', 'in_progress', 'Additional changes requested by the project manager')).status
      ).toBe(200);
      // Outsiders cannot see or move the task.
      expect((await step('outsider', 'todo', 'Trying to move a task I do not own')).status).toBe(404);

      const history = await api('worker').get(`/api/v1/tasks/${ids.task}/history`);
      expect(history.status).toBe(200);
      const transitions = history.body.data
        .slice()
        .reverse()
        .map((h: { previousStatus: string | null; newStatus: string }) => `${h.previousStatus}->${h.newStatus}`);
      expect(transitions).toEqual([
        'null->todo',
        'todo->in_progress',
        'in_progress->in_review',
        'in_review->completed',
        'completed->in_progress',
      ]);
      expect(history.body.data[0].reason).toBe('Additional changes requested by the project manager');

      const task = await Task.findById(ids.task).lean();
      expect(task?.status).toBe('in_progress');
      expect(task?.completedAt ?? null).toBeNull();

      const statusNotif = await Notification.findOne({
        recipientUserId: actors.manager.userId,
        type: 'task_status_changed',
        entityId: ids.task,
      }).lean();
      expect(statusNotif).not.toBeNull();
    });

    it('blocks history mutation and hides tasks from non-members', async () => {
      await expect(
        TaskStatusHistory.updateOne({ taskId: ids.task }, { $set: { reason: 'tampered' } })
      ).rejects.toThrow(/append-only/);

      expect((await api('outsider').get(`/api/v1/tasks/${ids.task}`)).status).toBe(404);
      expect((await api('outsider').get(`/api/v1/tasks/${ids.task}/history`)).status).toBe(404);
      const list = await api('outsider').get(`/api/v1/tasks?projectId=${ids.project}`);
      expect(list.status).toBe(200);
      expect(list.body.data).toHaveLength(0);
      expect((await api('outsider').get(`/api/v1/projects/${ids.project}`)).status).toBe(404);
    });
  });

  // ---------------------------------------------------------------- Chat
  describe('Project chat and task discussion', () => {
    let projectConversationId = '';

    it('lets project members chat, derives the sender and paginates history', async () => {
      const conv = await api('worker').get(`/api/v1/chat/projects/${ids.project}/conversation`);
      expect(conv.status).toBe(200);
      projectConversationId = conv.body.data._id;

      const sent = await api('worker').post(`/api/v1/chat/conversations/${projectConversationId}/messages`, {
        messageType: 'text',
        content: 'Hello team, starting the dashboard today',
        senderId: actors.manager.userId, // spoof attempt: must be ignored
      });
      expect(sent.status).toBe(201);
      expect(String(sent.body.data.senderId._id)).toBe(actors.worker.userId);

      for (const content of ['Second message', 'Third message']) {
        expect(
          (await api('manager').post(`/api/v1/chat/conversations/${projectConversationId}/messages`, {
            content,
          })).status
        ).toBe(201);
      }

      const page1 = await api('manager').get(
        `/api/v1/chat/conversations/${projectConversationId}/messages?limit=2`
      );
      expect(page1.status).toBe(200);
      expect(page1.body.data.items.map((m: { content: string }) => m.content)).toEqual([
        'Second message',
        'Third message',
      ]);
      expect(page1.body.data.hasMore).toBe(true);
      const page2 = await api('manager').get(
        `/api/v1/chat/conversations/${projectConversationId}/messages?limit=2&before=${page1.body.data.nextCursor}`
      );
      expect(page2.body.data.items[0].content).toBe('Hello team, starting the dashboard today');

      const unread = await api('worker').get('/api/v1/chat/unread-count');
      expect(unread.body.data.totalUnread).toBeGreaterThanOrEqual(2);
      await api('worker').post(`/api/v1/chat/conversations/${projectConversationId}/read`);
      const unreadAfter = await api('worker').get('/api/v1/chat/unread-count');
      expect(unreadAfter.body.data.totalUnread).toBe(0);

      const empty = await api('worker').post(
        `/api/v1/chat/conversations/${projectConversationId}/messages`,
        { content: '   ' }
      );
      expect(empty.status).toBe(400);
    });

    it('supports task discussions and blocks unrelated employees', async () => {
      const conv = await api('worker').get(`/api/v1/chat/tasks/${ids.task}/conversation`);
      expect(conv.status).toBe(200);
      const msg = await api('manager').post(`/api/v1/chat/conversations/${conv.body.data._id}/messages`, {
        content: 'Please also add the attendance widget',
      });
      expect(msg.status).toBe(201);

      expect((await api('outsider').get(`/api/v1/chat/projects/${ids.project}/conversation`)).status).toBe(404);
      expect((await api('outsider').get(`/api/v1/chat/tasks/${ids.task}/conversation`)).status).toBe(404);
      expect(
        (await api('outsider').get(`/api/v1/chat/conversations/${projectConversationId}/messages`)).status
      ).toBe(404);
      expect(
        (await api('outsider').post(`/api/v1/chat/conversations/${projectConversationId}/messages`, {
          content: 'Let me in',
        })).status
      ).toBe(404);
    });
  });

  // ---------------------------------------------------------------- EOD + checkout
  describe('Checkout, EOD reporting and checkout reminders', () => {
    it('creates one EOD report on checkout, resolves recipients and prevents duplicates', async () => {
      expect((await api('worker').post('/api/v1/attendance/check-in')).status).toBe(201);

      const preview = await api('worker').get('/api/v1/eod/preview');
      expect(preview.status).toBe(200);

      const checkout = await api('worker').post('/api/v1/attendance/check-out', {
        eod: {
          workCompleted: 'Built the dashboard layout',
          currentProgress: 'Widgets 70% done',
          pendingWork: 'Attendance widget',
          blockers: 'Waiting for API spec',
        },
      });
      expect(checkout.status).toBe(200);
      expect(checkout.body.data.checkOutAt).toBeDefined();
      const reportId = checkout.body.data.eodReport._id;

      const duplicate = await api('worker').post('/api/v1/attendance/check-out', {});
      expect(duplicate.status).toBe(409);
      expect(await EodReport.countDocuments({ employeeId: actors.worker.employeeId })).toBe(1);

      await flushInProcessJobs();
      const report = await EodReport.findById(reportId).lean();
      expect(report?.status).toBe('delivered');
      expect(report?.workUpdate?.workCompleted).toBe('Built the dashboard layout');
      // Manager is both project manager and reporting manager: exactly one delivery.
      const managerEntries = report!.recipients.filter((r) => String(r.userId) === actors.manager.userId);
      expect(managerEntries).toHaveLength(1);
      expect(managerEntries[0].roles.sort()).toEqual(['project_manager', 'reporting_manager']);
      expect(managerEntries[0].inAppStatus).toBe('sent');
      expect(report!.recipients.some((r) => String(r.userId) === actors.worker.userId)).toBe(false);
      expect(report!.taskActivity?.statusChanges.length).toBeGreaterThanOrEqual(4);
      expect(report!.taskActivity?.statusChanges.every((c) => c.reason.length > 0)).toBe(true);
      expect(report!.employeeSnapshot?.reportingManager).toContain('JestManager');

      // Re-processing a delivered report is a no-op (idempotent).
      expect(await eodService.process(reportId)).toEqual({ skipped: true });
      expect(
        await Notification.countDocuments({ recipientUserId: actors.manager.userId, type: 'eod_report' })
      ).toBe(1);

      // Visibility
      expect((await api('worker').get(`/api/v1/eod/reports/${reportId}`)).status).toBe(200);
      expect((await api('manager').get(`/api/v1/eod/reports/${reportId}`)).status).toBe(200);
      expect((await api('outsider').get(`/api/v1/eod/reports/${reportId}`)).status).toBe(404);
      const mine = await api('worker').get('/api/v1/eod/reports?scope=mine');
      expect(mine.body.data.map((r: { _id: string }) => String(r._id))).toContain(reportId);
    });

    it('marks failed generation for retry with attempt tracking', async () => {
      const ghost = await EodReport.create({
        employeeId: new Types.ObjectId(),
        dateKey: '2026-01-01',
        source: 'scheduled',
        status: 'queued',
      });
      ids.employees.push(String(ghost.employeeId)); // cleaned up in afterAll
      await expect(eodService.process(String(ghost._id))).rejects.toThrow(/Employee not found/);
      const failed = await EodReport.findById(ghost._id).lean();
      expect(failed?.status).toBe('failed');
      expect(failed?.attempts).toBe(1);
      expect(failed?.lastError).toMatch(/Employee not found/);
      await expect(eodService.process(String(ghost._id))).rejects.toThrow();
      expect((await EodReport.findById(ghost._id).lean())?.attempts).toBe(2);
    });

    it('computes the 8:30 PM IST reminder instant independent of server timezone', () => {
      const instant = orgLocalToUtc('2026-11-30', 20 * 60 + 30);
      expect(instant.toISOString()).toBe('2026-11-30T15:00:00.000Z');
      const parts = getOrgTimeParts(instant);
      expect(parts).toMatchObject({ dateKey: '2026-11-30', hour: 20, minute: 30 });
    });

    it('reminds only employees still checked in, once, and persists the notification for offline users', async () => {
      // Outsider checks in and stays checked in; worker already checked out above.
      expect((await api('outsider').post('/api/v1/attendance/check-in')).status).toBe(201);
      const today = getOrgDateKey();
      const settings = { ...DEFAULT_ATTENDANCE_SETTINGS, checkoutReminderTime: '23:59' };
      const scope = { employeeIds: [actors.worker.employeeId, actors.outsider.employeeId] };

      const early = await attendanceReminderService.runCheckoutReminders(
        orgLocalToUtc(today, 23 * 60 + 58),
        settings,
        scope
      );
      expect(early).toMatchObject({ sent: 0, skipped: 'not_due' });

      const due = orgLocalToUtc(today, 23 * 60 + 59);
      const first = await attendanceReminderService.runCheckoutReminders(due, settings, scope);
      expect(first.sent).toBe(1);
      const second = await attendanceReminderService.runCheckoutReminders(due, settings, scope);
      expect(second.sent).toBe(0);

      expect(
        await AttendanceReminder.countDocuments({ employeeId: actors.worker.employeeId, dateKey: today })
      ).toBe(0);
      // Offline user: the reminder is waiting in MongoDB on next login.
      const list = await api('outsider').get('/api/v1/notifications?type=checkout_reminder&unreadOnly=true');
      expect(list.body.data).toHaveLength(1);
      expect(list.body.data[0].actionUrl).toBe('/attendance?checkout=1');

      // "Check Out Now": checkout works and a later sweep does not re-remind.
      const checkout = await api('outsider').post('/api/v1/attendance/check-out', {});
      expect(checkout.status).toBe(200);
      const third = await attendanceReminderService.runCheckoutReminders(due, settings, scope);
      expect(third.sent).toBe(0);
      await flushInProcessJobs();
    });
  });
});
