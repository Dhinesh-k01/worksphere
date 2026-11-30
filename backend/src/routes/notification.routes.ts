import { Router } from 'express';
import {
  getUnreadNotificationCount,
  listMyNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../controllers/notification.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { validateRequest } from '../middlewares/validate.middleware.js';
import { z } from 'zod';
import { NOTIFICATION_TYPES } from '../models/index.js';
import {
  objectIdParamSchema,
  paginationQuerySchema,
} from '../validators/common.validator.js';

const listNotificationsQuerySchema = paginationQuerySchema.extend({
  unreadOnly: z.enum(['true', 'false']).optional(),
  type: z.enum(NOTIFICATION_TYPES as [string, ...string[]]).optional(),
});

const router = Router();

router.use(authenticate);

router.get('/', validateRequest({ query: listNotificationsQuerySchema }), listMyNotifications);
router.get('/unread-count', getUnreadNotificationCount);
router.patch('/read-all', markAllNotificationsRead);
router.patch(
  '/:id/read',
  validateRequest({ params: objectIdParamSchema }),
  markNotificationRead
);

export default router;
