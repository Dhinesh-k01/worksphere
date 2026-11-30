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
  ConversationMember,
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

describe('Task Permissions, Project Progress & Chat Group Exit', () => {
  const suffix = `${Date.now().toString().slice(-6)}${Math.floor(Math.random() * 90 + 10)}`;
  const password = 'Jest@Pass123';
  let server: http.Server;
  let baseUrl = '';
  let deptId = '';
  let projectId = '';
  let projectConvId = '';
  let task1Id = '';
  let task2Id = '';

  const created = { users: [] as string[], employees: [] as string[] };
  const actors: Record<string, { token: string; userId: string; employeeId: string }> = {};
  const sockets: Socket[] = [];

  const makeActor = async (key: string, roleSlug: string) => {
    const role = await Role.findOne({ slug: roleSlug });
    if (!role) throw new Error(`Role ${roleSlug} missing`);
    const email = `jest.tpci.${key}.${suffix}@worksphere.local`;
    const emp = await Employee.create({
      employeeCode: `JTPCI-${key.toUpperCase()}-${suffix}`,
      firstName: `Tpci${key}`,
      lastName: 'Jest',
      email,
      phone: `95${suffix.slice(0, 8).padEnd(8, '0')}`,
      departmentId: deptId,
      designation: 'Engineer',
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

  beforeAll(async () => {
    await setupTestDb();
    server = http.createServer(app);
    initSocketServer(server);
    await new Promise<void>((resolve) => server.listen(0, resolve));
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

    const dept = await Department.create({ name: `Jest TPCI Dept ${suffix}`, code: `JTPCI${suffix}` });
    deptId = String(dept._id);

    await makeActor('manager', 'project_manager');
    await makeActor('worker', 'employee');

    const projRes = await request(app)
      .post('/api/v1/projects')
      .set('Authorization', `Bearer ${actors.manager.token}`)
      .send({
        name: `Jest TPCI Project ${suffix}`,
        code: `JTPCIP${suffix}`,
        managerId: actors.manager.employeeId,
        memberIds: [actors.worker.employeeId],
        startDate: '2026-01-01',
        status: 'active',
        progress: 99, // Should be ignored; starts at 0
      });
    expect(projRes.status).toBe(201);
    expect(projRes.body.data.progress).toBe(0);
    projectId = projRes.body.data._id;

    const convRes = await request(app)
      .get(`/api/v1/chat/projects/${projectId}/conversation`)
      .set('Authorization', `Bearer ${actors.manager.token}`);
    expect(convRes.status).toBe(200);
    projectConvId = convRes.body.data._id;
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
      await ConversationMember.deleteMany({ conversationId: { $in: convIds } });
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

  it('restricts task status changes for assigned employees and recalculates project progress automatically', async () => {
    const t1 = await request(app)
      .post('/api/v1/tasks')
      .set('Authorization', `Bearer ${actors.manager.token}`)
      .send({
        title: 'Task One',
        projectId,
        assigneeId: actors.worker.employeeId,
        priority: 'medium',
        status: 'todo',
      });
    expect(t1.status).toBe(201);
    task1Id = t1.body.data._id;

    const t2 = await request(app)
      .post('/api/v1/tasks')
      .set('Authorization', `Bearer ${actors.manager.token}`)
      .send({
        title: 'Task Two',
        projectId,
        assigneeId: actors.worker.employeeId,
        priority: 'high',
        status: 'todo',
      });
    expect(t2.status).toBe(201);
    task2Id = t2.body.data._id;

    // Assigned employee cannot change task status directly
    const workerMove = await request(app)
      .patch(`/api/v1/tasks/${task1Id}/status`)
      .set('Authorization', `Bearer ${actors.worker.token}`)
      .send({ status: 'in_progress', reason: 'Trying to move my own task' });
    expect(workerMove.status).toBe(403);

    // Manager completes Task One -> progress becomes 50%
    const m1 = await request(app)
      .patch(`/api/v1/tasks/${task1Id}/status`)
      .set('Authorization', `Bearer ${actors.manager.token}`)
      .send({ status: 'completed', reason: 'Verified Task One completion' });
    expect(m1.status).toBe(200);

    let proj = await request(app)
      .get(`/api/v1/projects/${projectId}`)
      .set('Authorization', `Bearer ${actors.manager.token}`);
    expect(proj.body.data.progress).toBe(50);
    expect(proj.body.data.completedTaskCount).toBe(1);
    expect(proj.body.data.totalTaskCount).toBe(2);

    // Manager completes Task Two -> progress becomes 100%
    const m2 = await request(app)
      .patch(`/api/v1/tasks/${task2Id}/status`)
      .set('Authorization', `Bearer ${actors.manager.token}`)
      .send({ status: 'completed', reason: 'Verified Task Two completion' });
    expect(m2.status).toBe(200);

    proj = await request(app)
      .get(`/api/v1/projects/${projectId}`)
      .set('Authorization', `Bearer ${actors.manager.token}`);
    expect(proj.body.data.progress).toBe(100);

    // Reopen Task Two -> progress drops back to 50%
    const reopen = await request(app)
      .patch(`/api/v1/tasks/${task2Id}/status`)
      .set('Authorization', `Bearer ${actors.manager.token}`)
      .send({ status: 'in_progress', reason: 'Reopening for additional validation' });
    expect(reopen.status).toBe(200);

    proj = await request(app)
      .get(`/api/v1/projects/${projectId}`)
      .set('Authorization', `Bearer ${actors.manager.token}`);
    expect(proj.body.data.progress).toBe(50);
  });

  it('allows employee to leave project chat, creates system message, revokes access, preserves task, and supports re-adding', async () => {
    const managerSocket = await connect(actors.manager.token);
    const workerSocket = await connect(actors.worker.token);
    expect((await emitWithAck(managerSocket, 'chat:join', projectConvId)).ok).toBe(true);
    expect((await emitWithAck(workerSocket, 'chat:join', projectConvId)).ok).toBe(true);

    // Send a message before leaving so history exists
    const msgRes = await request(app)
      .post(`/api/v1/chat/conversations/${projectConvId}/messages`)
      .set('Authorization', `Bearer ${actors.worker.token}`)
      .send({ messageType: 'text', content: 'Checking in before leaving chat' });
    expect(msgRes.status).toBe(201);
    const existingMsgId = msgRes.body.data._id;

    // Worker leaves group
    const leaveRes = await request(app)
      .post(`/api/v1/chat/conversations/${projectConvId}/leave`)
      .set('Authorization', `Bearer ${actors.worker.token}`);
    expect(leaveRes.status).toBe(200);
    expect(leaveRes.body.data.systemMessage.messageType).toBe('system');
    expect(leaveRes.body.data.systemMessage.content).toContain('left the group');

    // Departed user cannot send messages, react, or read messages
    const sendAfter = await request(app)
      .post(`/api/v1/chat/conversations/${projectConvId}/messages`)
      .set('Authorization', `Bearer ${actors.worker.token}`)
      .send({ messageType: 'text', content: 'Should be blocked' });
    expect(sendAfter.status).toBe(403);

    const reactAfter = await request(app)
      .post(`/api/v1/chat/conversations/${projectConvId}/messages/${existingMsgId}/reactions`)
      .set('Authorization', `Bearer ${actors.worker.token}`)
      .send({ emoji: '👍' });
    expect(reactAfter.status).toBe(403);

    const listAfter = await request(app)
      .get(`/api/v1/chat/conversations/${projectConvId}/messages`)
      .set('Authorization', `Bearer ${actors.worker.token}`);
    expect(listAfter.status).toBe(403);

    // Project task assignment is still preserved!
    const taskStillAccessible = await request(app)
      .get(`/api/v1/tasks/${task1Id}`)
      .set('Authorization', `Bearer ${actors.worker.token}`);
    expect(taskStillAccessible.status).toBe(200);

    // Manager sees worker in formerMembers and NOT in active members
    const membersRes = await request(app)
      .get(`/api/v1/chat/conversations/${projectConvId}/members`)
      .set('Authorization', `Bearer ${actors.manager.token}`);
    expect(membersRes.status).toBe(200);
    expect(
      membersRes.body.data.members.some((m: { userId?: string }) => m.userId === actors.worker.userId)
    ).toBe(false);
    expect(
      membersRes.body.data.formerMembers.some((m: { userId?: string }) => m.userId === actors.worker.userId)
    ).toBe(true);

    // Manager re-adds worker
    const readdRes = await request(app)
      .post(`/api/v1/chat/conversations/${projectConvId}/members/readd`)
      .set('Authorization', `Bearer ${actors.manager.token}`)
      .send({ userId: actors.worker.userId });
    expect(readdRes.status).toBe(200);
    expect(readdRes.body.data.systemMessage.content).toContain('was added to the group');

    // No duplicate ConversationMember records
    const memCount = await ConversationMember.countDocuments({
      conversationId: projectConvId,
      userId: actors.worker.userId,
    });
    expect(memCount).toBe(1);

    // Worker can read messages again (including preserved history & system messages)
    const listRestored = await request(app)
      .get(`/api/v1/chat/conversations/${projectConvId}/messages`)
      .set('Authorization', `Bearer ${actors.worker.token}`);
    expect(listRestored.status).toBe(200);
    expect(listRestored.body.data.items.some((m: { _id: string }) => m._id === existingMsgId)).toBe(true);
  });
});
