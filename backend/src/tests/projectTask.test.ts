import { Types } from 'mongoose';
import request from 'supertest';
import app from '../app.js';
import {
  Department,
  Employee,
  Project,
  Task,
  TaskComment,
  TaskStatusHistory,
} from '../models/index.js';
import { loginAsAdmin, setupTestDb, teardownTestDb } from './helpers/testSetup.js';

describe('Project & Task API Integration Tests', () => {
  let adminToken = '';
  const suffix = Date.now().toString().slice(-5);
  let deptId = '';
  let empId = '';
  let projectId = '';
  let taskId = '';

  beforeAll(async () => {
    await setupTestDb();
    adminToken = await loginAsAdmin();

    const dept = await Department.create({
      name: `Jest Proj Dept ${suffix}`,
      code: `JPD${suffix}`,
    });
    deptId = String(dept._id);

    const emp = await Employee.create({
      employeeCode: `JPE-${suffix}`,
      firstName: 'Proj',
      lastName: 'Lead',
      email: `jest.proj.${suffix}@worksphere.local`,
      phone: '9997776665',
      departmentId: dept._id,
      designation: 'Project Lead',
      joiningDate: new Date('2026-01-01'),
    });
    empId = String(emp._id);
  });

  afterAll(async () => {
    if (taskId) {
      await TaskComment.deleteMany({ taskId });
      // History is append-only in the app; tests clean up via the raw collection.
      await TaskStatusHistory.collection.deleteMany({ taskId: new Types.ObjectId(taskId) });
      await Task.deleteOne({ _id: taskId });
    }
    if (projectId) await Project.deleteOne({ _id: projectId });
    if (empId) await Employee.deleteOne({ _id: empId });
    if (deptId) await Department.deleteOne({ _id: deptId });
    await teardownTestDb();
  });

  it('creates project & task, rejects invalid dates, updates status, and adds comment', async () => {
    const badProj = await request(app)
      .post('/api/v1/projects')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Bad Dates',
        code: `JBAD${suffix}`,
        managerId: empId,
        startDate: '2026-05-10',
        endDate: '2026-05-01',
      });
    expect(badProj.status).toBe(400);

    const projRes = await request(app)
      .post('/api/v1/projects')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: `Jest Project ${suffix}`,
        code: `JPRJ${suffix}`,
        managerId: empId,
        memberIds: [empId],
        startDate: '2026-02-01',
        status: 'active',
        progress: 20,
      });
    expect(projRes.status).toBe(201);
    projectId = projRes.body.data._id;

    const taskRes = await request(app)
      .post('/api/v1/tasks')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: `Jest Task ${suffix}`,
        projectId,
        assigneeId: empId,
        reporterId: empId,
        priority: 'high',
      });
    expect(taskRes.status).toBe(201);
    taskId = taskRes.body.data._id;

    const statusRes = await request(app)
      .patch(`/api/v1/tasks/${taskId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'completed', reason: 'Verified in Jest integration test' });
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.data.status).toBe('completed');

    const commentRes = await request(app)
      .post(`/api/v1/tasks/${taskId}/comments`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ content: 'Verified in Jest integration test' });
    expect(commentRes.status).toBe(201);
  });
});
