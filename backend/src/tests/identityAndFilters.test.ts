import request from 'supertest';
import app from '../app.js';
import { Department, Employee, IdentityRegistry, User } from '../models/index.js';
import { loginAsAdmin, setupTestDb, teardownTestDb } from './helpers/testSetup.js';

describe('Global Identity Uniqueness, Phone Validation, Documents & Filters', () => {
  let adminToken = '';
  const suffix = Date.now().toString().slice(-6);
  const deptCode = `IDP${suffix}`;
  let deptId = '';
  const createdEmployeeIds: string[] = [];
  const createdUserIds: string[] = [];
  const trackedValues: string[] = [];

  beforeAll(async () => {
    await setupTestDb();
    adminToken = await loginAsAdmin();

    const deptRes = await request(app)
      .post('/api/v1/departments')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: `Identity Test Dept ${suffix}`, code: deptCode });
    expect(deptRes.status).toBe(201);
    deptId = deptRes.body.data._id;
  });

  afterAll(async () => {
    if (trackedValues.length > 0) {
      await IdentityRegistry.deleteMany({ value: { $in: trackedValues } });
    }
    if (createdEmployeeIds.length > 0) {
      await Employee.deleteMany({ _id: { $in: createdEmployeeIds } });
    }
    if (createdUserIds.length > 0) {
      await User.deleteMany({ _id: { $in: createdUserIds } });
    }
    if (deptId) {
      await Department.deleteOne({ _id: deptId });
    }
    await teardownTestDb();
  });

  describe('Indian and International Mobile Validation', () => {
    it('rejects invalid Indian mobile numbers (<10 digits, >10 digits, letters, invalid prefix)', async () => {
      const invalidCases = [
        '987654321',   // 9 digits
        '98765432101', // 11 digits
        '98AB543210',  // letters
        '1234567890',  // invalid starting digit
      ];

      for (let i = 0; i < invalidCases.length; i++) {
        const res = await request(app)
          .post('/api/v1/employees')
          .set('Authorization', `Bearer ${adminToken}`)
          .send({
            employeeCode: `INV-${suffix}-${i}`,
            firstName: 'Invalid',
            lastName: 'Phone',
            email: `invalid.phone.${suffix}.${i}@worksphere.local`,
            countryCode: '+91',
            mobileNumber: invalidCases[i],
            departmentId: deptId,
            designation: 'Tester',
            joiningDate: '2026-01-10',
          });
        expect(res.status).toBe(400);
      }
    });

    it('accepts valid 10-digit Indian mobile and international numbers', async () => {
      const indianEmail = `valid.in.${suffix}@worksphere.local`;
      const indianPhone = `9876${suffix}`;
      trackedValues.push(indianEmail, `+91${indianPhone}`);

      const resIn = await request(app)
        .post('/api/v1/employees')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          employeeCode: `VIN-${suffix}`,
          firstName: 'Aarav',
          lastName: 'Sharma',
          email: indianEmail,
          countryCode: '+91',
          mobileNumber: indianPhone,
          departmentId: deptId,
          designation: 'Software Engineer',
          joiningDate: '2026-01-15',
        });

      expect(resIn.status).toBe(201);
      expect(resIn.body.data.countryCode).toBe('+91');
      expect(resIn.body.data.mobileNumber).toBe(indianPhone);
      expect(resIn.body.data.phoneE164).toBe(`+91${indianPhone}`);
      createdEmployeeIds.push(resIn.body.data._id);

      const usEmail = `valid.us.${suffix}@worksphere.local`;
      const usPhone = `4155${suffix}`;
      trackedValues.push(usEmail, `+1${usPhone}`);

      const resUs = await request(app)
        .post('/api/v1/employees')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          employeeCode: `VUS-${suffix}`,
          firstName: 'Alex',
          lastName: 'Morgan',
          email: usEmail,
          countryCode: '+1',
          mobileNumber: usPhone,
          departmentId: deptId,
          designation: 'Product Manager',
          joiningDate: '2026-01-20',
        });

      expect(resUs.status).toBe(201);
      expect(resUs.body.data.countryCode).toBe('+1');
      expect(resUs.body.data.phoneE164).toBe(`+1${usPhone}`);
      createdEmployeeIds.push(resUs.body.data._id);
    });
  });

  describe('Global Uniqueness Across Users & Employees', () => {
    it('prevents duplicate email across User -> Employee and duplicate phone across Employees', async () => {
      const sharedEmail = `cross.unique.${suffix}@worksphere.local`;
      const uniquePhone1 = `8765${suffix}`;
      const uniquePhone2 = `7654${suffix}`;
      trackedValues.push(sharedEmail, `+91${uniquePhone1}`, `+91${uniquePhone2}`);

      // Register a user with sharedEmail
      const regRes = await request(app).post('/api/v1/auth/register').send({
        firstName: 'Cross',
        lastName: 'User',
        email: sharedEmail,
        password: 'Password@123',
      });
      expect(regRes.status).toBe(201);
      if (regRes.body.data?.user?.id) {
        createdUserIds.push(regRes.body.data.user.id);
      }

      // Attempt to create employee with same email -> 409
      const dupEmailEmp = await request(app)
        .post('/api/v1/employees')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          employeeCode: `CE-${suffix}`,
          firstName: 'Cross',
          lastName: 'Employee',
          email: sharedEmail,
          countryCode: '+91',
          mobileNumber: uniquePhone1,
          departmentId: deptId,
          designation: 'Analyst',
          joiningDate: '2026-01-12',
        });
      expect(dupEmailEmp.status).toBe(409);
      expect(dupEmailEmp.body.message).toMatch(/email/i);

      // Create valid employee with unique email & uniquePhone1
      const okEmail = `emp.unique.${suffix}@worksphere.local`;
      trackedValues.push(okEmail);
      const okEmp = await request(app)
        .post('/api/v1/employees')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          employeeCode: `OK-${suffix}`,
          firstName: 'Primary',
          lastName: 'Holder',
          email: okEmail,
          countryCode: '+91',
          mobileNumber: uniquePhone1,
          departmentId: deptId,
          designation: 'Developer',
          joiningDate: '2026-01-12',
        });
      expect(okEmp.status).toBe(201);
      const okEmpId = okEmp.body.data._id;
      createdEmployeeIds.push(okEmpId);

      // Self-update without changing email or phone should succeed
      const selfUpdate = await request(app)
        .patch(`/api/v1/employees/${okEmpId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          email: okEmail,
          countryCode: '+91',
          mobileNumber: uniquePhone1,
          designation: 'Senior Developer',
        });
      expect(selfUpdate.status).toBe(200);
      expect(selfUpdate.body.data.designation).toBe('Senior Developer');

      // Another employee with same phone -> 409
      const dupPhoneEmail = `emp.dupphone.${suffix}@worksphere.local`;
      trackedValues.push(dupPhoneEmail);
      const dupPhoneRes = await request(app)
        .post('/api/v1/employees')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          employeeCode: `DP-${suffix}`,
          firstName: 'Dup',
          lastName: 'Phone',
          email: dupPhoneEmail,
          countryCode: '+91',
          mobileNumber: uniquePhone1,
          departmentId: deptId,
          designation: 'Developer',
          joiningDate: '2026-01-14',
        });
      expect(dupPhoneRes.status).toBe(409);
      expect(dupPhoneRes.body.message).toMatch(/mobile|phone/i);
    });
  });

  describe('Employee Document Attach & Delete and Server-Side Filters', () => {
    it('attaches and removes an employee document and filters employees server-side', async () => {
      const targetId = createdEmployeeIds[0];
      expect(targetId).toBeTruthy();

      const addDocRes = await request(app)
        .post(`/api/v1/employees/${targetId}/documents`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'Offer Letter',
          url: 'https://example.com/offer-letter.pdf',
          mimeType: 'application/pdf',
        });
      expect(addDocRes.status).toBe(200);
      const docs = addDocRes.body.data.documents;
      expect(docs.length).toBeGreaterThanOrEqual(1);
      const docId = docs[docs.length - 1]._id;

      const delDocRes = await request(app)
        .delete(`/api/v1/employees/${targetId}/documents/${docId}`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(delDocRes.status).toBe(200);
      expect(
        delDocRes.body.data.documents.some((d: { _id: string }) => d._id === docId)
      ).toBe(false);

      // Multi-filter + date range query on employees
      const filterRes = await request(app)
        .get(
          `/api/v1/employees?departmentId=${deptId}&designation=Software&joiningDateFrom=2026-01-01&joiningDateTo=2026-01-31`
        )
        .set('Authorization', `Bearer ${adminToken}`);
      expect(filterRes.status).toBe(200);
      expect(filterRes.body.data.some((e: { _id: string }) => e._id === targetId)).toBe(
        true
      );
    });
  });
});
