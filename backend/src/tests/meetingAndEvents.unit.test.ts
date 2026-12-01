import request from 'supertest';
import app from '../app.js';
import { generateEventId } from '../services/eventsRecorder.service.js';
import {
  addActionItemSchema,
  createMeetingSchema,
  listEventsQuerySchema,
} from '../validators/meetingAndEvents.validator.js';

describe('Meetings & Events Recorder (Unit)', () => {
  it('generates unique operational event IDs', () => {
    const a = generateEventId();
    const b = generateEventId();
    expect(a.startsWith('EVT-')).toBe(true);
    expect(a).not.toBe(b);
  });

  it('validates meeting, action item, and events query schemas', () => {
    const validMeeting = createMeetingSchema.safeParse({
      title: 'Sprint 14 Review',
      meetingType: 'sprint_planning',
      startTime: '2026-12-01T10:00:00.000Z',
      endTime: '2026-12-01T11:00:00.000Z',
    });
    expect(validMeeting.success).toBe(true);

    const badTimes = createMeetingSchema.safeParse({
      title: 'Invalid Meeting',
      startTime: '2026-12-01T11:00:00.000Z',
      endTime: '2026-12-01T10:00:00.000Z',
    });
    expect(badTimes.success).toBe(false);

    expect(addActionItemSchema.safeParse({ title: 'Prepare release notes' }).success).toBe(true);
    expect(listEventsQuerySchema.safeParse({ eventType: 'meeting_created' }).success).toBe(true);
  });

  it('blocks unauthenticated access to meetings and events recorder endpoints', async () => {
    const [mRes, mCreateRes, eRes] = await Promise.all([
      request(app).get('/api/v1/meetings'),
      request(app).post('/api/v1/meetings').send({ title: 'Test' }),
      request(app).get('/api/v1/events-recorder'),
    ]);
    expect(mRes.status).toBe(401);
    expect(mCreateRes.status).toBe(401);
    expect(eRes.status).toBe(401);
  });
});
