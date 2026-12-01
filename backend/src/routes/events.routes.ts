import { Router } from 'express';
import { PERMISSIONS } from '../config/permissions.js';
import { listOrganizationalEvents } from '../controllers/meetingAndEvents.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { requirePermissions } from '../middlewares/rbac.middleware.js';
import { validateRequest } from '../middlewares/validate.middleware.js';
import { listEventsQuerySchema } from '../validators/meetingAndEvents.validator.js';

const router = Router();

router.use(authenticate);

router.get(
  '/',
  requirePermissions(PERMISSIONS.EVENTS_READ),
  validateRequest({ query: listEventsQuerySchema }),
  listOrganizationalEvents
);

export default router;
