import request from 'supertest';
import app from '../app.js';
import {
  resolvePortalClientScope,
  sanitizeClientTicket,
} from '../services/clientPortal.service.js';
import {
  addClientCommentSchema,
  createClientTicketSchema,
  provisionClientUserSchema,
} from '../validators/clientPortal.validator.js';

describe('Client Portal unit tests', () => {
  it('enforces strict client isolation in resolvePortalClientScope', () => {
    expect(resolvePortalClientScope('client-a', undefined, false)).toBe('client-a');
    expect(resolvePortalClientScope('client-a', 'client-a', false)).toBe('client-a');

    // Non-manager client user cannot access another client's portal
    expect(() => resolvePortalClientScope('client-a', 'client-b', false)).toThrow(
      'Cross-client portal access is forbidden'
    );

    // Unlinked non-manager user cannot access portal
    expect(() => resolvePortalClientScope(undefined, 'client-a', false)).toThrow(
      'Your account is not linked to a client organization'
    );

    // Manager can preview a specific client
    expect(resolvePortalClientScope(undefined, 'client-b', true)).toBe('client-b');
  });

  it('strips internal staff notes in sanitizeClientTicket', () => {
    const sanitized = sanitizeClientTicket({
      _id: 't1',
      ticketId: 'TKT-0010',
      subject: 'Invoice question',
      description: 'Need breakdown',
      category: 'billing',
      priority: 'medium',
      status: 'open',
      comments: [
        { body: 'We are checking this for you.', isInternal: false, createdAt: '2026-12-01' },
        { body: 'INTERNAL: ask finance lead', isInternal: true, createdAt: '2026-12-01' },
      ],
      createdAt: '2026-12-01',
      updatedAt: '2026-12-01',
    });

    expect(sanitized.comments).toHaveLength(1);
    expect(sanitized.comments[0].body).toBe('We are checking this for you.');
  });

  it('validates Client Portal Zod schemas', () => {
    const validTicket = createClientTicketSchema.safeParse({
      subject: 'API credentials issue',
      description: 'Staging webhook key returns 401',
      priority: 'high',
    });
    expect(validTicket.success).toBe(true);

    const emptyComment = addClientCommentSchema.safeParse({ body: '' });
    expect(emptyComment.success).toBe(false);

    const validProvision = provisionClientUserSchema.safeParse({
      clientId: '507f1f77bcf86cd799439011',
      email: 'portal@acme.com',
      firstName: 'Alex',
    });
    expect(validProvision.success).toBe(true);
  });

  it('requires authentication on all Client Portal endpoints', async () => {
    const ovRes = await request(app).get('/api/v1/client-portal/overview');
    expect(ovRes.status).toBe(401);

    const docRes = await request(app).get('/api/v1/client-portal/documents');
    expect(docRes.status).toBe(401);

    const tktRes = await request(app).get('/api/v1/client-portal/tickets');
    expect(tktRes.status).toBe(401);
  });
});
