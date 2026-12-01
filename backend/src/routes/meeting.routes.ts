import { Router } from 'express';
import { z } from 'zod';
import { PERMISSIONS } from '../config/permissions.js';
import {
  addMeetingActionItem,
  createMeeting,
  getMeetingById,
  listMeetings,
  updateMeeting,
  updateMeetingActionItem,
} from '../controllers/meetingAndEvents.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { requirePermissions } from '../middlewares/rbac.middleware.js';
import { validateRequest } from '../middlewares/validate.middleware.js';
import { objectIdParamSchema, objectIdSchema } from '../validators/common.validator.js';
import {
  addActionItemSchema,
  createMeetingSchema,
  listMeetingsQuerySchema,
  updateActionItemSchema,
  updateMeetingSchema,
} from '../validators/meetingAndEvents.validator.js';

const router = Router();

router.use(authenticate);

router.get(
  '/',
  requirePermissions(PERMISSIONS.MEETING_READ),
  validateRequest({ query: listMeetingsQuerySchema }),
  listMeetings
);

router.get(
  '/:id',
  requirePermissions(PERMISSIONS.MEETING_READ),
  validateRequest({ params: objectIdParamSchema }),
  getMeetingById
);

router.post(
  '/',
  requirePermissions(PERMISSIONS.MEETING_MANAGE),
  validateRequest({ body: createMeetingSchema }),
  createMeeting
);

router.patch(
  '/:id',
  requirePermissions(PERMISSIONS.MEETING_MANAGE),
  validateRequest({ params: objectIdParamSchema, body: updateMeetingSchema }),
  updateMeeting
);

router.post(
  '/:id/action-items',
  requirePermissions(PERMISSIONS.MEETING_MANAGE),
  validateRequest({ params: objectIdParamSchema, body: addActionItemSchema }),
  addMeetingActionItem
);

router.patch(
  '/:id/action-items/:itemId',
  requirePermissions(PERMISSIONS.MEETING_MANAGE),
  validateRequest({
    params: z.object({ id: objectIdSchema, itemId: objectIdSchema }),
    body: updateActionItemSchema,
  }),
  updateMeetingActionItem
);

export default router;
