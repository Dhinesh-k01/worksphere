import request from 'supertest';
import app from '../app.js';
import {
  isKnownMenuKey,
  MENU_CATEGORIES,
  MENU_ITEMS,
  validateMenuRegistry,
} from '../config/menuRegistry.js';

describe('Centralized Menu Registry (Unit)', () => {
  it('validates registry integrity with no duplicates, invalid groups, or invalid parents', () => {
    expect(validateMenuRegistry()).toBe(true);
    expect(MENU_CATEGORIES).toHaveLength(8);
    expect(MENU_ITEMS.filter((i) => i.active)).toHaveLength(26);
  });

  it('recognizes all registered menu keys and legacy keys, and rejects unknown keys', () => {
    for (const item of MENU_ITEMS) {
      expect(isKnownMenuKey(item.id)).toBe(true);
    }
    expect(isKnownMenuKey('leave')).toBe(true);
    expect(isKnownMenuKey('non_existent_menu_key')).toBe(false);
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
