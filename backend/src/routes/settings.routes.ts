import { Router } from 'express';
import { PERMISSIONS } from '../config/permissions.js';
import {
  getAttendanceSettings,
  updateAttendanceSettings,
} from '../controllers/eod.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { requirePermissions } from '../middlewares/rbac.middleware.js';
import { validateRequest } from '../middlewares/validate.middleware.js';
import { updateAttendanceSettingsSchema } from '../validators/eod.validator.js';

const router = Router();

router.use(authenticate);

// Readable by every signed-in user: the checkout UI needs the EOD policy.
router.get('/attendance', getAttendanceSettings);
router.patch(
  '/attendance',
  requirePermissions(PERMISSIONS.ATTENDANCE_REMINDER_CONFIGURE),
  validateRequest({ body: updateAttendanceSettingsSchema }),
  updateAttendanceSettings
);

export default router;
