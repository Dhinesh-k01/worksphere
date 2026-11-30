import http from 'node:http';
import { AddressInfo } from 'node:net';
import bcrypt from 'bcryptjs';
import { Types } from 'mongoose';
import { io as connectClient, Socket } from 'socket.io-client';
import request from 'supertest';
import app from '../app.js';
import {
  Conversation,
  ConversationMember,
  Department,
  Employee,
  Message,
  Notification,
  Project,
  Role,
  Task,
  TaskStatusHistory,
  User,
} from '../models/index.js';
import { closeSocketServer, initSocketServer } from '../sockets/socket.js';
import { setupTestDb, teardownTestDb } from './helpers/testSetup.js';

/**
 * Real Socket.IO delivery: authenticated connections, user rooms, authorized
 * project/conversation rooms and live task-assignment notifications.
 */
describe('Real-time notifications and authorized socket rooms', () => {
  const suffix = `${Date.now().toString().slice(-6)}${Math.floor(Math.random() * 90 + 10)}`;
  const password = 'Jest@Pass123';
  let server: http.Server;
  let baseUrl = '';
  let deptId = '';
  let projectId = '';
  const created = { users: [] as string[], employees: [] as string[] };
  const actors: Record<string, { token: string; userId: string; employeeId: string }> = {};
  const sockets: Socket[] = [];

  const makeActor = async (key: string, roleSlug: string) => {
    const role = await Role.findOne({ slug: roleSlug });
    if (!role) throw new Error(`Role ${roleSlug} missing — run npm run db:migrate:advanced`);
    const email = `jest.rt.${key}.${suffix}@worksphere.local`;
    const emp = await Employee.create({
      employeeCode: `JRT-${key.toUpperCase()}-${suffix}`,
      firstName: `Rt${key}`,
      lastName: 'Jest',
      email,
      phone: `97${suffix.slice(0, 8).padEnd(8, '0')}`,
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
    actors[key] = { token: login.body.data.accessToken, userId: String(user._id), employeeId: String(emp._id) };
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

    const dept = await Department.create({ name: `Jest RT Dept ${suffix}`, code: `JRT${suffix}` });
    deptId = String(dept._id);
    await makeActor('manager', 'project_manager');
    await makeActor('worker', 'employee');
    await makeActor('outsider', 'employee');

    const project = await request(app)
      .post('/api/v1/projects')
      .set('Authorization', `Bearer ${actors.manager.token}`)
      .send({
        name: `Jest RT Project ${suffix}`,
        code: `JRTP${suffix}`,
        managerId: actors.manager.employeeId,
        memberIds: [actors.worker.employeeId],
        startDate: '2026-01-01',
        status: 'active',
      });
    expect(project.status).toBe(201);
    projectId = project.body.data._id;
  });

  afterAll(async () => {
    sockets.forEach((s) => s.disconnect());
    await closeSocketServer();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    if (projectId) {
      const pid = new Types.ObjectId(projectId);
      const convs = await Conversation.find({ projectId: pid }, { _id: 1 }).lean();
      const convIds = convs.map((c) => c._id);
      await Message.deleteMany({ conversationId: { $in: convIds } });
      await ConversationMember.deleteMany({ conversationId: { $in: convIds } });
      await Conversation.deleteMany({ _id: { $in: convIds } });
      await TaskStatusHistory.collection.deleteMany({ projectId: pid });
      await Task.deleteMany({ projectId: pid });
      await Project.deleteOne({ _id: pid });
    }
    const userIds = created.users.map((id) => new Types.ObjectId(id));
    await Notification.deleteMany({ recipientUserId: { $in: userIds } });
    await User.deleteMany({ _id: { $in: userIds } });
    await Employee.deleteMany({ _id: { $in: created.employees } });
    if (deptId) await Department.deleteOne({ _id: deptId });
    await teardownTestDb();
  });

  it('rejects sockets without a valid token', async () => {
    await expect(connect('not-a-real-token')).rejects.toThrow(/Invalid or expired socket token/);
  });

  it('delivers task-assignment notifications in real time to the assignee only', async () => {
    const workerSocket = await connect(actors.worker.token);
    const outsiderSocket = await connect(actors.outsider.token);
    let outsiderGotIt = false;
    outsiderSocket.on('notification:new', () => {
      outsiderGotIt = true;
    });

    const notified = waitFor<{ type: string; actionUrl: string; metadata: { projectName: string } }>(
      workerSocket,
      'notification:new',
      (n) => n.type === 'task_assigned'
    );
    const counted = waitFor<{ unreadCount: number }>(workerSocket, 'notification:count');

    const task = await request(app)
      .post('/api/v1/tasks')
      .set('Authorization', `Bearer ${actors.manager.token}`)
      .send({ title: `Realtime task ${suffix}`, projectId, assigneeId: actors.worker.employeeId, priority: 'urgent' });
    expect(task.status).toBe(201);

    const notification = await notified;
    expect(notification.actionUrl).toBe(`/tasks/${task.body.data._id}`);
    expect(notification.metadata.projectName).toContain('Jest RT Project');
    expect((await counted).unreadCount).toBeGreaterThanOrEqual(1);
    expect(outsiderGotIt).toBe(false);
  });

  it('authorizes project and conversation rooms on the server', async () => {
    const workerSocket = await connect(actors.worker.token);
    const outsiderSocket = await connect(actors.outsider.token);

    expect((await emitWithAck(workerSocket, 'project:join', projectId)).ok).toBe(true);
    expect((await emitWithAck(outsiderSocket, 'project:join', projectId)).ok).toBe(false);

    const conv = await request(app)
      .get(`/api/v1/chat/projects/${projectId}/conversation`)
      .set('Authorization', `Bearer ${actors.worker.token}`);
    expect(conv.status).toBe(200);
    const conversationId = conv.body.data._id;

    expect((await emitWithAck(workerSocket, 'chat:join', conversationId)).ok).toBe(true);
    expect((await emitWithAck(outsiderSocket, 'chat:join', conversationId)).ok).toBe(false);

    let outsiderSaw = false;
    outsiderSocket.on('chat:message', () => {
      outsiderSaw = true;
    });
    const incoming = waitFor<{ message: { content: string; senderId: { _id: string } } }>(
      workerSocket,
      'chat:message'
    );
    const sent = await request(app)
      .post(`/api/v1/chat/conversations/${conversationId}/messages`)
      .set('Authorization', `Bearer ${actors.manager.token}`)
      .send({ content: 'Live message from the manager' });
    expect(sent.status).toBe(201);
    const received = await incoming;
    expect(received.message.content).toBe('Live message from the manager');
    expect(received.message.senderId._id).toBe(actors.manager.userId);
    expect(outsiderSaw).toBe(false);
  });
});
