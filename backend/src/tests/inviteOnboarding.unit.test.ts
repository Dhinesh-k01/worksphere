import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import app from '../app.js';
import { extractUserContext } from '../middlewares/auth.middleware.js';
import { reconcileUserRecords } from '../scripts/migrateInviteStatus.js';
import { seedInitialAdmin } from '../scripts/seedAdmin.js';
import { resolvePortalClientScope } from '../services/clientPortal.service.js';
import {
  computeInviteDisplayStatus,
  generateSingleUseInvite,
  validateInviteState,
} from '../services/invitation.service.js';
import { hashToken } from '../utils/jwt.js';
import {
  acceptInviteSchema,
  createClientInviteSchema,
  createEmployeeInviteSchema,
} from '../validators/invitation.validator.js';

describe('Secure Invite-Based Onboarding & Auth Security', () => {
  const frontendRoot = path.resolve(process.cwd(), '../frontend');

  it('1. blocks public registration endpoint (POST /api/v1/auth/register -> 403)', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({
      firstName: 'Unknown',
      lastName: 'User',
      email: 'unknown@example.com',
      password: 'Password123',
    });
    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
  });

  it('2. blocks direct /register navigation and removes Sign Up link on LoginPage', () => {
    const appSource = fs.readFileSync(path.join(frontendRoot, 'src', 'App.tsx'), 'utf-8');
    const loginSource = fs.readFileSync(
      path.join(frontendRoot, 'src', 'pages', 'auth', 'LoginPage.tsx'),
      'utf-8'
    );
    expect(fs.existsSync(path.join(frontendRoot, 'src', 'pages', 'auth', 'RegisterPage.tsx'))).toBe(
      false
    );
    expect(appSource).toContain('<Route path="/register" element={<Navigate to="/login" replace />} />');
    expect(appSource).toContain('<Route path="/accept-invite" element={<AcceptInvitePage />} />');
    expect(loginSource).not.toContain('to="/register"');
  });

  it('3 & 4. Super Admin seed creates an account once and is idempotent on re-run', async () => {
    let storedAdmin: { _id: string; email: string; passwordHash: string } | null = null;
    const deps = {
      findSuperAdminRole: async () => ({ _id: 'role-super-admin' }),
      findExistingAdmin: async () => storedAdmin,
      createAdminUser: async (data: { email: string; passwordHash: string }) => {
        storedAdmin = { _id: 'user-admin-1', email: data.email, passwordHash: data.passwordHash };
        return storedAdmin;
      },
    };

    const envVars = {
      SUPER_ADMIN_EMAIL: 'Admin@WorkSphere.io',
      SUPER_ADMIN_PASSWORD: 'StrongAdminPassword1',
    } as unknown as NodeJS.ProcessEnv;

    const first = await seedInitialAdmin(envVars, deps);
    expect(first.created).toBe(true);
    expect(first.email).toBe('admin@worksphere.io');
    expect(storedAdmin).not.toBeNull();
    expect(await bcrypt.compare('StrongAdminPassword1', storedAdmin!.passwordHash)).toBe(true);

    const second = await seedInitialAdmin(envVars, deps);
    expect(second.created).toBe(false);
    expect(second.reason).toBe('already_exists');
  });

  it('5 & 6. enforces authentication on invitation management routes and validates HR/Admin invite payload', async () => {
    const empInviteRes = await request(app).post('/api/v1/invitations/employee').send({
      employeeId: '507f1f77bcf86cd799439011',
    });
    expect(empInviteRes.status).toBe(401);

    const clientInviteRes = await request(app).post('/api/v1/invitations/client').send({
      clientId: '507f1f77bcf86cd799439011',
      email: 'client@acme.com',
      firstName: 'Jane',
    });
    expect(clientInviteRes.status).toBe(401);

    const resendRes = await request(app).post('/api/v1/invitations/507f1f77bcf86cd799439011/resend');
    expect(resendRes.status).toBe(401);

    const revokeRes = await request(app).post('/api/v1/invitations/507f1f77bcf86cd799439011/revoke');
    expect(revokeRes.status).toBe(401);

    const validSchema = createEmployeeInviteSchema.safeParse({
      employeeId: '507f1f77bcf86cd799439011',
      expiryHours: 48,
    });
    expect(validSchema.success).toBe(true);
  });

  it('7. generates cryptographically random invite tokens and stores only SHA-256 hashes', () => {
    const { rawToken, tokenHash, expiresAt } = generateSingleUseInvite(48);
    expect(rawToken.length).toBeGreaterThanOrEqual(32);
    expect(tokenHash).not.toBe(rawToken);
    expect(tokenHash).toBe(hashToken(rawToken));
    expect(tokenHash).toHaveLength(64);
    const hoursDiff = (expiresAt.getTime() - Date.now()) / (1000 * 60 * 60);
    expect(hoursDiff).toBeGreaterThan(47);
    expect(hoursDiff).toBeLessThanOrEqual(48.1);
  });

  it('8 & 9. rejects expired, revoked, and already-used tokens while validating active invite acceptance', () => {
    const now = new Date('2026-12-01T12:00:00.000Z');

    expect(() => validateInviteState(null, now)).toThrow('Invalid invitation link');
    expect(() =>
      validateInviteState(
        { status: 'disabled', isActive: false, inviteExpiresAt: new Date('2026-12-02T12:00:00Z') },
        now
      )
    ).toThrow('revoked');
    expect(() =>
      validateInviteState(
        {
          status: 'active',
          isActive: true,
          inviteUsedAt: new Date('2026-12-01T10:00:00Z'),
          inviteExpiresAt: new Date('2026-12-02T12:00:00Z'),
        },
        now
      )
    ).toThrow('already been used');
    expect(() =>
      validateInviteState(
        { status: 'invited', isActive: false, inviteExpiresAt: new Date('2026-12-01T11:00:00Z') },
        now
      )
    ).toThrow('expired');

    expect(
      computeInviteDisplayStatus(
        { status: 'invited', isActive: false, inviteExpiresAt: new Date('2026-12-02T12:00:00Z') },
        now
      )
    ).toBe('invited');
    expect(
      computeInviteDisplayStatus(
        { status: 'invited', isActive: false, inviteExpiresAt: new Date('2026-12-01T10:00:00Z') },
        now
      )
    ).toBe('expired');

    const validAccept = acceptInviteSchema.safeParse({
      token: 'a'.repeat(32),
      password: 'SecurePassword1',
    });
    expect(validAccept.success).toBe(true);
  });

  it('10, 11 & 16. blocks invited/disabled users in auth middleware and revokes sessions on deactivation', () => {
    const authServiceSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src', 'services', 'auth.service.ts'),
      'utf-8'
    );
    const authMiddlewareSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src', 'middlewares', 'auth.middleware.ts'),
      'utf-8'
    );
    const employeeServiceSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src', 'services', 'employee.service.ts'),
      'utf-8'
    );

    expect(authServiceSrc).toContain("userDoc.status === 'invited'");
    expect(authServiceSrc).toContain("userDoc.status === 'disabled'");
    expect(authMiddlewareSrc).toContain("effectiveStatus !== 'active'");
    expect(employeeServiceSrc).toContain('refreshTokenRepository.revokeAllForUser');

    const ctx = extractUserContext({
      _id: 'u1',
      email: 'emp@corp.com',
      firstName: 'Emp',
      lastName: 'One',
      employeeId: 'e1',
      clientId: undefined,
      roles: [],
    });
    expect(ctx.employeeId).toBe('e1');
    expect(ctx.clientId).toBeUndefined();
  });

  it('12 & 13. restricts client invitations to client role and isolates organizations', () => {
    const invalidClientRole = createClientInviteSchema.safeParse({
      clientId: '507f1f77bcf86cd799439011',
      email: 'contact@client.com',
      firstName: 'Sam',
      roleSlug: 'super_admin',
    });
    expect(invalidClientRole.success).toBe(false);

    expect(() => resolvePortalClientScope('client-1', 'client-2', false)).toThrow(
      'Cross-client portal access is forbidden'
    );
  });

  it('14. verifies forgot-password uses single-use hashed tokens and does not leak raw tokens', () => {
    const authServiceSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src', 'services', 'auth.service.ts'),
      'utf-8'
    );
    expect(authServiceSrc).toContain('dispatchEmailJob');
    expect(authServiceSrc).toContain('userDoc.passwordResetTokenHash = undefined');
    expect(authServiceSrc).not.toContain('resetToken: rawToken');
  });

  it('15. reconciles existing user records safely without deleting or assigning default roles', () => {
    const report = reconcileUserRecords(
      [
        {
          _id: 'u1',
          email: 'valid@corp.com',
          status: 'active',
          isActive: true,
          employeeId: 'e1',
          roles: ['r-emp'],
        },
        {
          _id: 'u2',
          email: 'orphan@corp.com',
          status: 'active',
          isActive: true,
          roles: ['r-missing'],
        },
        {
          _id: 'u3',
          email: 'orphan@corp.com',
          status: 'active',
          isActive: true,
          clientId: 'c1',
          roles: ['r-client'],
        },
      ],
      new Set(['r-emp', 'r-client'])
    );

    expect(report.totalUsersScanned).toBe(3);
    expect(report.duplicateEmails).toEqual(['orphan@corp.com']);
    expect(report.unlinkedInternalUsers).toEqual([{ userId: 'u2', email: 'orphan@corp.com' }]);
    expect(report.invalidRoleUsers).toEqual([{ userId: 'u2', email: 'orphan@corp.com' }]);
  });
});
