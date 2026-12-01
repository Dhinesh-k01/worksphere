import request from 'supertest';
import app from '../app.js';
import {
  addClientNoteSchema,
  createClientSchema,
  updateClientStatusSchema,
} from '../validators/client.validator.js';

describe('Client Master (Unit & Route Guards)', () => {
  it('validates createClientSchema with required fields and optional details', () => {
    const valid = createClientSchema.safeParse({
      companyName: 'Acme Enterprise Pvt Ltd',
      primaryContactPerson: 'Rohan Sharma',
      contactEmail: 'rohan@acme.in',
      phoneCountryCode: '+91',
      phoneNumber: '9876543210',
      clientType: 'enterprise',
      industry: 'FinTech',
      taxInfo: { gstNumber: '29ABCDE1234F1Z5' },
    });
    expect(valid.success).toBe(true);

    const missingEmail = createClientSchema.safeParse({
      companyName: 'Acme Enterprise Pvt Ltd',
      primaryContactPerson: 'Rohan Sharma',
      contactEmail: 'not-an-email',
      phoneNumber: '9876543210',
    });
    expect(missingEmail.success).toBe(false);
  });

  it('validates status updates and communication notes', () => {
    expect(updateClientStatusSchema.safeParse({ status: 'onboarding' }).success).toBe(true);
    expect(updateClientStatusSchema.safeParse({ status: 'unknown' }).success).toBe(false);
    expect(
      addClientNoteSchema.safeParse({ type: 'call', summary: 'Discussed Q1 scope' }).success
    ).toBe(true);
  });

  it('blocks unauthenticated access to all client endpoints', async () => {
    const [listRes, exportRes, createRes] = await Promise.all([
      request(app).get('/api/v1/clients'),
      request(app).get('/api/v1/clients/export'),
      request(app).post('/api/v1/clients').send({ companyName: 'Test' }),
    ]);
    expect(listRes.status).toBe(401);
    expect(exportRes.status).toBe(401);
    expect(createRes.status).toBe(401);
  });
});
