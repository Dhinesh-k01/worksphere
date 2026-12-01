import fs from 'fs';
import path from 'path';
import request from 'supertest';
import app from '../app.js';
import { isKnownMenuKey, MENU_CATEGORIES, MENU_ITEMS } from '../config/menuRegistry.js';
import { ADVANCED_ROLE_DEFINITIONS, ADVANCED_ROLE_GRANTS } from '../config/permissions.js';

describe('Phase 16 — Final Integration and Security Parity', () => {
  const frontendRoot = path.resolve(process.cwd(), '../frontend');

  it('maintains parity between backend menuRegistry, frontend menuRegistry, and App.tsx routes', () => {
    const activeItems = MENU_ITEMS.filter((i) => i.active);
    expect(MENU_CATEGORIES).toHaveLength(8);
    expect(activeItems).toHaveLength(26);

    const frontendMenuSource = fs.readFileSync(
      path.join(frontendRoot, 'src', 'config', 'menuRegistry.tsx'),
      'utf-8'
    );
    const appTsxSource = fs.readFileSync(
      path.join(frontendRoot, 'src', 'App.tsx'),
      'utf-8'
    );

    for (const item of activeItems) {
      expect(frontendMenuSource).toContain(`id: '${item.id}'`);
      expect(frontendMenuSource).toContain(`route: '${item.route}'`);
      expect(appTsxSource).toContain(`path="${item.route}"`);
    }

    for (const menuKey of ADVANCED_ROLE_GRANTS.super_admin.menuKeys) {
      expect(isKnownMenuKey(menuKey)).toBe(true);
    }
  });

  it('isolates the Client role from internal HR, Finance, and Admin permissions', () => {
    const clientRole = ADVANCED_ROLE_DEFINITIONS.find((r) => r.slug === 'client');
    expect(clientRole).toBeDefined();

    const forbiddenPrefixes = [
      'employee.',
      'department.',
      'hr_config.',
      'attendance.',
      'leave.',
      'reimbursement.',
      'roles.',
      'audit.',
      'payroll.',
    ];

    for (const perm of clientRole!.permissionKeys) {
      for (const prefix of forbiddenPrefixes) {
        expect(perm.startsWith(prefix)).toBe(false);
      }
    }
  });

  it('enforces authentication (401) across all enterprise API modules and includes security headers', async () => {
    const metaRes = await request(app).get('/api/v1/meta/menus');
    expect(metaRes.status).toBe(200);
    expect(metaRes.headers['x-content-type-options']).toBe('nosniff');

    const protectedEndpoints = [
      '/api/v1/clients',
      '/api/v1/projects',
      '/api/v1/project-assignments',
      '/api/v1/time-tracking/entries',
      '/api/v1/timesheets',
      '/api/v1/tickets',
      '/api/v1/hr-config/celebrations',
      '/api/v1/meetings',
      '/api/v1/events-recorder',
      '/api/v1/project-repository/documents?projectId=507f1f77bcf86cd799439011',
      '/api/v1/reimbursements',
      '/api/v1/reminders',
      '/api/v1/client-portal/overview',
      '/api/v1/reports/enterprise',
    ];

    for (const endpoint of protectedEndpoints) {
      const res = await request(app).get(endpoint);
      expect(res.status).toBe(401);
    }
  });
});
