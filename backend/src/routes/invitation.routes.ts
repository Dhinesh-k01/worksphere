import { Router } from 'express';
import {
  acceptInvitation,
  createClientInvitation,
  createEmployeeInvitation,
  resendInvitation,
  revokeInvitation,
  validateInvitationToken,
} from '../controllers/invitation.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { authRateLimiter } from '../middlewares/rateLimit.middleware.js';
import { requireAnyPermission } from '../middlewares/rbac.middleware.js';
import { validateRequest } from '../middlewares/validate.middleware.js';
import {
  acceptInviteSchema,
  createClientInviteSchema,
  createEmployeeInviteSchema,
  resendInviteSchema,
  revokeInviteSchema,
  validateInviteQuerySchema,
} from '../validators/invitation.validator.js';

const router = Router();

// Public token validation & acceptance (rate-limited)
router.get(
  '/validate',
  authRateLimiter,
  validateRequest({ query: validateInviteQuerySchema }),
  validateInvitationToken
);
router.post(
  '/accept',
  authRateLimiter,
  validateRequest({ body: acceptInviteSchema }),
  acceptInvitation
);

// Authenticated HR/Admin invitation management
router.use(authenticate);

router.post(
  '/employee',
  requireAnyPermission('employee.create', 'employee.update', 'users.manage'),
  validateRequest({ body: createEmployeeInviteSchema }),
  createEmployeeInvitation
);

router.post(
  '/client',
  requireAnyPermission('client_portal.manage', 'client.create', 'client.update'),
  validateRequest({ body: createClientInviteSchema }),
  createClientInvitation
);

router.post(
  '/:userId/resend',
  requireAnyPermission('employee.create', 'employee.update', 'client_portal.manage', 'users.manage'),
  validateRequest({ body: resendInviteSchema }),
  resendInvitation
);

router.post(
  '/:userId/revoke',
  requireAnyPermission('employee.delete', 'employee.update', 'client_portal.manage', 'users.manage'),
  validateRequest({ body: revokeInviteSchema }),
  revokeInvitation
);

export default router;
