import http from 'node:http';
import { AddressInfo } from 'node:net';
import bcrypt from 'bcryptjs';
import { Types } from 'mongoose';
import { io as connectClient, Socket } from 'socket.io-client';
import request from 'supertest';
import app from '../app.js';
import {
  AuditLog,
  Conversation,
  Department,
  Employee,
  Message,
  MessageReaction,
  Notification,
  Project,
  Role,
  Task,
  TaskAssignmentHistory,
  TaskStatusHistory,
  User,
} from '../models/index.js';
import { closeSocketServer, initSocketServer } from '../sockets/socket.js';
import { setupTestDb, teardownTestDb } from './helpers/testSetup.js';

describe('Team Chat Enhancements: Reactions, Task Ownership & Member Management', () => {
  const suffix = `${Date.now().toString().slice(-6)}${Math.floor(Math.random() * 90 + 10)}`;
  const password = 'Jest@Pass123';
  let server: http.Server;
  let baseUrl = '';
  let deptId = '';
  let projectId = '';
  let projectConvId = '';
  let taskId = '';
  let taskConvId = '';
  let messageId = '';

  const created = { users: [] as string[], employees: [] as string[] };
  const actors: Record<string, { token: string; userId: string; employeeId: string }> = {};
  const sockets: Socket[] = [];

  const makeActor = async (key: string, roleSlug: string, designation = 'Engineer') => {
    const role = await Role.findOne({ slug: roleSlug });
    if (!role) throw new Error(`Role ${roleSlug} missing — run npm run db:migrate:advanced`);
    const email = `jest.tce.${key}.${suffix}@worksphere.local`;
    const emp = await Employee.create({
      employeeCode: `JTCE-${key.toUpperCase()}-${suffix}`,
      firstName: `Tce${key}`,
      lastName: 'Jest',
      email,
      phone: `96${suffix.slice(0, 8).padEnd(8, '0')}`,
      departmentId: deptId,
      designation,
      joiningDate: new Date('2025-01-01'),
    });
    const user = await User.create({
      email,
      passwordHash: await bcrypt.hash(password, 10),
      firstName: emp.firstName,
      lastName: 'Jest',
      roles: [role._id],
      employeeId: emp._id,
    });
    emp.userId = user._id as Types.ObjectId;
    await emp.save();
    created.users.push(String(user._id));
    created.employees.push(String(emp._id));
    const login = await request(app).post('/api/v1/auth/login').send({ email, password });
    expect(login.status).toBe(200);
    actors[key] = {
      token: login.body.data.accessToken,
      userId: String(user._id),
      employeeId: String(emp._id),
    };
  };

  const connect = (token: string) =>
    new Promise<Socket>((resolve, reject) => {
      const s = connectClient(baseUrl, { auth: { token }, transports: ['websocket'], reconnection: false });
      sockets.push(s);
      s.once('connect', () => resolve(s));
      s.once('connect_error', (err) => reject(err));
    });

  const emitWithAck = (s: Socket, event: string, payload: string) =>
    new Promise<{ ok: boolean; error?: string }>((resolve) => s.emit(event, payload, resolve));

  const waitFor = <T>(s: Socket, event: string, predicate: (p: T) => boolean = () => true, ms = 10000) =>
    new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`Timed out waiting for ${event}`)), ms);
      const handler = (payload: T) => {
        if (!predicate(payload)) return;
        clearTimeout(timer);
        s.off(event, handler);
        resolve(payload);
      };
      s.on(event, handler);
    });

  beforeAll(async () => {
    await setupTestDb();
    server = http.createServer(app);
    initSocketServer(server);
    await new Promise<void>((resolve) => server.listen(0, resolve));
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

    const dept = await Department.create({ name: `Jest TCE Dept ${suffix}`, code: `JTCE${suffix}` });
    deptId = String(dept._id);

    await makeActor('manager', 'project_manager', 'Project Manager');
    await makeActor('leader', 'team_leader', 'Team Leader');
    await makeActor('worker', 'employee', 'Full Stack Developer');
    await makeActor('collab', 'employee', 'QA Engineer');
    await makeActor('newmember', 'employee', 'UI/UX Designer');
    await makeActor('outsider', 'employee', 'External');

    const projectRes = await request(app)
      .post('/api/v1/projects')
      .set('Authorization', `Bearer ${actors.manager.token}`)
      .send({
        name: `Jest TCE Project ${suffix}`,
        code: `JTCEP${suffix}`,
        managerId: actors.manager.employeeId,
        teamLeaderId: actors.leader.employeeId,
        memberIds: [actors.worker.employeeId, actors.collab.employeeId],
        startDate: '2026-01-01',
        status: 'active',
      });
    expect(projectRes.status).toBe(201);
    projectId = projectRes.body.data._id;

    const convRes = await request(app)
      .get(`/api/v1/chat/projects/${projectId}/conversation`)
      .set('Authorization', `Bearer ${actors.manager.token}`);
    expect(convRes.status).toBe(200);
    projectConvId = convRes.body.data._id;

    const msgRes = await request(app)
      .post(`/api/v1/chat/conversations/${projectConvId}/messages`)
      .set('Authorization', `Bearer ${actors.manager.token}`)
      .send({ messageType: 'text', content: 'API integration has been completed successfully.' });
    expect(msgRes.status).toBe(201);
    messageId = msgRes.body.data._id;
  });

  afterAll(async () => {
    sockets.forEach((s) => s.disconnect());
    await closeSocketServer();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    if (projectId) {
      const pid = new Types.ObjectId(projectId);
      const convs = await Conversation.find({ projectId: pid }, { _id: 1 }).lean();
      const convIds = convs.map((c) => c._id);
      await MessageReaction.deleteMany({ conversationId: { $in: convIds } });
      await Message.deleteMany({ conversationId: { $in: convIds } });
      await Conversation.deleteMany({ _id: { $in: convIds } });
      await TaskAssignmentHistory.collection.deleteMany({ projectId: pid });
      await TaskStatusHistory.collection.deleteMany({ projectId: pid });
      await Task.deleteMany({ projectId: pid });
      await Project.deleteOne({ _id: pid });
    }
    if (created.users.length) {
      const uids = created.users.map((id) => new Types.ObjectId(id));
      await Notification.deleteMany({ recipientUserId: { $in: uids } });
      await AuditLog.deleteMany({ actorUserId: { $in: uids } });
      await User.deleteMany({ _id: { $in: uids } });
    }
    if (created.employees.length) {
      await Employee.deleteMany({ _id: { $in: created.employees.map((id) => new Types.ObjectId(id)) } });
    }
    if (deptId) await Department.deleteOne({ _id: deptId });
    await teardownTestDb();
  });

  describe('Message Reactions', () => {
    it('supports adding, changing, removing reactions, real-time sync, and blocks unauthorized users', async () => {
      const workerSocket = await connect(actors.worker.token);
      const joinAck = await emitWithAck(workerSocket, 'chat:join', projectConvId);
      expect(joinAck.ok).toBe(true);

      const reactionEventPromise = waitFor<{ conversationId: string; messageId: string; reactions: Array<{ emoji: string; count: number }> }>(
        workerSocket,
        'message:reaction:updated',
        (p) => p.messageId === messageId
      );

      // Manager adds 👍
      const r1 = await request(app)
        .post(`/api/v1/chat/conversations/${projectConvId}/messages/${messageId}/reactions`)
        .set('Authorization', `Bearer ${actors.manager.token}`)
        .send({ emoji: '👍' });
      expect(r1.status).toBe(200);
      expect(r1.body.data.action).toBe('added');
      expect(r1.body.data.reactions).toEqual(
        expect.arrayContaining([expect.objectContaining({ emoji: '👍', count: 1 })])
      );

      const socketPayload = await reactionEventPromise;
      expect(socketPayload.reactions[0].emoji).toBe('👍');

      // Worker adds ❤️
      const r2 = await request(app)
        .post(`/api/v1/chat/conversations/${projectConvId}/messages/${messageId}/reactions`)
        .set('Authorization', `Bearer ${actors.worker.token}`)
        .send({ emoji: '❤️' });
      expect(r2.status).toBe(200);
      expect(r2.body.data.reactions).toHaveLength(2);

      // Worker changes ❤️ to 🎉 (still 1 active reaction per user)
      const r3 = await request(app)
        .post(`/api/v1/chat/conversations/${projectConvId}/messages/${messageId}/reactions`)
        .set('Authorization', `Bearer ${actors.worker.token}`)
        .send({ emoji: '🎉' });
      expect(r3.status).toBe(200);
      expect(r3.body.data.action).toBe('updated');
      expect(r3.body.data.reactions.find((x: { emoji: string }) => x.emoji === '❤️')).toBeUndefined();
      expect(r3.body.data.reactions.find((x: { emoji: string }) => x.emoji === '🎉')?.count).toBe(1);

      // Fetch persisted messages
      const listRes = await request(app)
        .get(`/api/v1/chat/conversations/${projectConvId}/messages`)
        .set('Authorization', `Bearer ${actors.worker.token}`);
      expect(listRes.status).toBe(200);
      const msg = listRes.body.data.items.find((m: { _id: string }) => m._id === messageId);
      expect(msg.reactions).toHaveLength(2);

      // Worker toggles 🎉 again -> removes it
      const r4 = await request(app)
        .post(`/api/v1/chat/conversations/${projectConvId}/messages/${messageId}/reactions`)
        .set('Authorization', `Bearer ${actors.worker.token}`)
        .send({ emoji: '🎉' });
      expect(r4.status).toBe(200);
      expect(r4.body.data.action).toBe('removed');
      expect(r4.body.data.reactions).toHaveLength(1);

      // Outsider cannot react
      const rOutsider = await request(app)
        .post(`/api/v1/chat/conversations/${projectConvId}/messages/${messageId}/reactions`)
        .set('Authorization', `Bearer ${actors.outsider.token}`)
        .send({ emoji: '👍' });
      expect([403, 404]).toContain(rOutsider.status);
    });
  });

  describe('Task Ownership, Permissions & Assignment History', () => {
    it('enforces task edit permissions on backend and records assignment/collaborator history', async () => {
      const createRes = await request(app)
        .post('/api/v1/tasks')
        .set('Authorization', `Bearer ${actors.leader.token}`)
        .send({
          title: 'Implement OAuth Flow',
          description: 'Build OAuth2 login',
          projectId,
          assigneeId: actors.worker.employeeId,
          priority: 'high',
          status: 'todo',
        });
      expect(createRes.status).toBe(201);
      taskId = createRes.body.data._id;

      // Regular employee views task -> canEdit: false
      const workerView = await request(app)
        .get(`/api/v1/tasks/${taskId}`)
        .set('Authorization', `Bearer ${actors.worker.token}`);
      expect(workerView.status).toBe(200);
      expect(workerView.body.data.canEdit).toBe(false);

      // Regular employee attempts to edit restricted fields -> 403
      const workerEdit = await request(app)
        .patch(`/api/v1/tasks/${taskId}`)
        .set('Authorization', `Bearer ${actors.worker.token}`)
        .send({ title: 'Hacked Title' });
      expect(workerEdit.status).toBe(403);

      // Regular employee attempts to add collaborator -> 403
      const workerAddCollab = await request(app)
        .post(`/api/v1/tasks/${taskId}/collaborators`)
        .set('Authorization', `Bearer ${actors.worker.token}`)
        .send({ employeeId: actors.collab.employeeId });
      expect(workerAddCollab.status).toBe(403);

      // Team Leader (assigner) edits title and reassigns task
      const leaderEdit = await request(app)
        .patch(`/api/v1/tasks/${taskId}`)
        .set('Authorization', `Bearer ${actors.leader.token}`)
        .send({
          title: 'Implement OAuth2 & PKCE Flow',
          assigneeId: actors.collab.employeeId,
          reassignmentReason: 'Shifted to QA/Security owner',
        });
      expect(leaderEdit.status).toBe(200);
      expect(leaderEdit.body.data.title).toBe('Implement OAuth2 & PKCE Flow');

      // Project Manager adds worker as collaborator
      const addCollab = await request(app)
        .post(`/api/v1/tasks/${taskId}/collaborators`)
        .set('Authorization', `Bearer ${actors.manager.token}`)
        .send({ employeeId: actors.worker.employeeId, reason: 'Needs dev support' });
      expect(addCollab.status).toBe(200);

      // Verify assignment history
      const histRes = await request(app)
        .get(`/api/v1/tasks/${taskId}/assignment-history`)
        .set('Authorization', `Bearer ${actors.worker.token}`);
      expect(histRes.status).toBe(200);
      const actions = histRes.body.data.map((h: { action: string }) => h.action);
      expect(actions).toEqual(expect.arrayContaining(['assigned', 'reassigned', 'collaborator_added']));

      // Open task discussion and check participants
      const taskConvRes = await request(app)
        .get(`/api/v1/chat/tasks/${taskId}/conversation`)
        .set('Authorization', `Bearer ${actors.worker.token}`);
      expect(taskConvRes.status).toBe(200);
      taskConvId = taskConvRes.body.data._id;

      const taskMembersRes = await request(app)
        .get(`/api/v1/chat/conversations/${taskConvId}/members`)
        .set('Authorization', `Bearer ${actors.worker.token}`);
      expect(taskMembersRes.status).toBe(200);
      expect(taskMembersRes.body.data.conversationType).toBe('task');
      const participantIds = taskMembersRes.body.data.members.map(
        (m: { employeeId: string }) => m.employeeId
      );
      expect(participantIds).toContain(actors.collab.employeeId);
      expect(participantIds).toContain(actors.worker.employeeId);
      expect(participantIds).not.toContain(actors.outsider.employeeId);
    });
  });

  describe('Project Member Visibility & Management', () => {
    it('lists project members, blocks unauthorized additions, enforces active-task guard on removal, and revokes access', async () => {
      // Unauthorized employee attempts to add member -> 403
      const unauthAdd = await request(app)
        .post(`/api/v1/projects/${projectId}/members`)
        .set('Authorization', `Bearer ${actors.worker.token}`)
        .send({ employeeIds: [actors.newmember.employeeId] });
      expect(unauthAdd.status).toBe(403);

      // Manager adds newmember -> 200
      const authAdd = await request(app)
        .post(`/api/v1/projects/${projectId}/members`)
        .set('Authorization', `Bearer ${actors.manager.token}`)
        .send({ employeeIds: [actors.newmember.employeeId] });
      expect(authAdd.status).toBe(200);

      // New member can view project chat members
      const membersRes = await request(app)
        .get(`/api/v1/chat/conversations/${projectConvId}/members`)
        .set('Authorization', `Bearer ${actors.newmember.token}`);
      expect(membersRes.status).toBe(200);
      expect(
        membersRes.body.data.members.some(
          (m: { employeeId: string }) => m.employeeId === actors.newmember.employeeId
        )
      ).toBe(true);

      // Attempting to remove collab (who has an active task) -> 409 Conflict
      const blockedRemove = await request(app)
        .delete(`/api/v1/projects/${projectId}/members/${actors.collab.employeeId}`)
        .set('Authorization', `Bearer ${actors.manager.token}`);
      expect(blockedRemove.status).toBe(409);

      // Removing newmember (no active tasks) -> 200
      const okRemove = await request(app)
        .delete(`/api/v1/projects/${projectId}/members/${actors.newmember.employeeId}`)
        .set('Authorization', `Bearer ${actors.manager.token}`);
      expect(okRemove.status).toBe(200);

      // Removed member loses project chat access
      const revokedAccess = await request(app)
        .get(`/api/v1/chat/conversations/${projectConvId}/messages`)
        .set('Authorization', `Bearer ${actors.newmember.token}`);
      expect(revokedAccess.status).toBe(404);

      // Historical messages remain preserved for authorized members
      const historyCheck = await request(app)
        .get(`/api/v1/chat/conversations/${projectConvId}/messages`)
        .set('Authorization', `Bearer ${actors.manager.token}`);
      expect(historyCheck.status).toBe(200);
      expect(historyCheck.body.data.items.some((m: { _id: string }) => m._id === messageId)).toBe(true);
    });
  });
});
