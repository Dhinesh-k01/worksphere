import request from 'supertest';
import app from '../app.js';
import { computeSlaDueAt, isTicketOverdue } from '../services/ticket.service.js';
import { createTicketSchema, escalateTicketSchema } from '../validators/ticket.validator.js';

describe('Ticketing System (Unit)', () => {
  it('computes SLA due dates by priority and respects custom SLA policies', () => {
    const createdAt = new Date('2026-12-01T08:00:00.000Z');
    const crit = computeSlaDueAt(createdAt, 'critical');
    expect(crit.slaMinutes).toBe(240);
    expect(crit.slaDueAt.toISOString()).toBe('2026-12-01T12:00:00.000Z');

    const med = computeSlaDueAt(createdAt, 'medium');
    expect(med.slaMinutes).toBe(1440);
    expect(med.slaDueAt.toISOString()).toBe('2026-12-02T08:00:00.000Z');
  });

  it('detects overdue tickets only when not resolved or closed', () => {
    const now = new Date('2026-12-02T10:00:00.000Z');
    const past = new Date('2026-12-02T08:00:00.000Z');

    expect(isTicketOverdue({ status: 'in_progress', slaDueAt: past }, now)).toBe(true);
    expect(isTicketOverdue({ status: 'resolved', slaDueAt: past }, now)).toBe(false);
    expect(isTicketOverdue({ status: 'closed', slaDueAt: past }, now)).toBe(false);
  });

  it('validates createTicketSchema and escalateTicketSchema', () => {
    expect(
      createTicketSchema.safeParse({
        subject: 'VPN access failing',
        description: 'Cannot connect to staging VPC since morning.',
        category: 'access',
        priority: 'high',
      }).success
    ).toBe(true);

    expect(escalateTicketSchema.safeParse({ reason: 'Client production outage' }).success).toBe(
      true
    );
    expect(escalateTicketSchema.safeParse({ reason: 'no' }).success).toBe(false);
  });

  it('blocks unauthenticated access to ticket endpoints', async () => {
    const [listRes, createRes] = await Promise.all([
      request(app).get('/api/v1/tickets'),
      request(app).post('/api/v1/tickets').send({ subject: 'Test' }),
    ]);
    expect(listRes.status).toBe(401);
    expect(createRes.status).toBe(401);
  });
});
