import { Router } from 'express';
import {
  getUnreadNotificationCount,
  listMyNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../controllers/notification.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { validateRequest } from '../middlewares/validate.middleware.js';
import {
  objectIdParamSchema,
  paginationQuerySchema,
} from '../validators/common.validator.js';

const router = Router();

router.use(authenticate);

router.get('/', validateRequest({ query: paginationQuerySchema }), listMyNotifications);
router.get('/unread-count', getUnreadNotificationCount);
router.patch('/read-all', markAllNotificationsRead);
router.patch(
  '/:id/read',
  validateRequest({ params: objectIdParamSchema }),
  markNotificationRead
);

export default router;
