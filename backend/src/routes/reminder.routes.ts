import { Router } from 'express';
import {
  cancelReminder,
  createReminder,
  getNotificationPreferences,
  listMyReminders,
  snoozeReminder,
  updateNotificationPreferences,
} from '../controllers/reminder.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { validateRequest } from '../middlewares/validate.middleware.js';
import { objectIdParamSchema } from '../validators/common.validator.js';
import {
  createReminderSchema,
  listRemindersQuerySchema,
  snoozeReminderSchema,
  updatePreferencesSchema,
} from '../validators/reminder.validator.js';

const router = Router();

router.use(authenticate);

router.get('/preferences', getNotificationPreferences);
router.put(
  '/preferences',
  validateRequest({ body: updatePreferencesSchema }),
  updateNotificationPreferences
);

router.get('/', validateRequest({ query: listRemindersQuerySchema }), listMyReminders);
router.post('/', validateRequest({ body: createReminderSchema }), createReminder);
router.post(
  '/:id/snooze',
  validateRequest({ params: objectIdParamSchema, body: snoozeReminderSchema }),
  snoozeReminder
);
router.post(
  '/:id/cancel',
  validateRequest({ params: objectIdParamSchema }),
  cancelReminder
);

export default router;
