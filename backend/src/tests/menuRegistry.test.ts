import request from 'supertest';
import app from '../app.js';
import { MENU_CATEGORIES, MENU_ITEMS, validateMenuRegistry } from '../config/menuRegistry.js';
import { setupTestDb, teardownTestDb } from './helpers/testSetup.js';

describe('Centralized Menu Registry & Categorized RBAC', () => {
  beforeAll(async () => {
    await setupTestDb();
  });

  afterAll(async () => {
    await teardownTestDb();
  });

  it('validates the centralized menu registry with no duplicates or invalid categories', () => {
    expect(validateMenuRegistry()).toBe(true);
    expect(MENU_CATEGORIES).toHaveLength(8);
    expect(MENU_ITEMS.filter((i) => i.active)).toHaveLength(26);
  });

  it('serves the categorized menu registry from GET /api/v1/meta/menus', async () => {
    const res = await request(app).get('/api/v1/meta/menus');
    expect(res.status).toBe(200);
    expect(res.body.data.categories).toHaveLength(8);
    expect(res.body.data.items).toHaveLength(26);
    expect(res.body.data.categories.map((c: { id: string }) => c.id)).toEqual([
      'overview',
      'organization',
      'project_task',
      'hr_attendance',
      'communication',
      'documents_finance',
      'reports_analytics',
      'admin_security',
    ]);
  });

  it('blocks unauthenticated access to role management endpoints', async () => {
    const res = await request(app).get('/api/v1/roles');
    expect(res.status).toBe(401);
  });
});
