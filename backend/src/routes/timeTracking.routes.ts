import { Router } from 'express';
import { PERMISSIONS } from '../config/permissions.js';
import {
  createManualTimeEntry,
  getActiveTimer,
  getTimeSummary,
  listTimeEntries,
  pauseTimer,
  resumeTimer,
  reviewTimeEntry,
  startTimer,
  stopTimer,
  updateTimeEntry,
} from '../controllers/timeTracking.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { requirePermissions } from '../middlewares/rbac.middleware.js';
import { validateRequest } from '../middlewares/validate.middleware.js';
import { objectIdParamSchema } from '../validators/common.validator.js';
import {
  createManualTimeEntrySchema,
  listTimeEntriesQuerySchema,
  reviewTimeEntrySchema,
  startTimerSchema,
  stopTimerSchema,
  updateTimeEntrySchema,
} from '../validators/timeTracking.validator.js';

const router = Router();

router.use(authenticate);

router.get('/timer', requirePermissions(PERMISSIONS.TIME_ENTRY_READ), getActiveTimer);
router.post(
  '/timer/start',
  requirePermissions(PERMISSIONS.TIME_ENTRY_CREATE),
  validateRequest({ body: startTimerSchema }),
  startTimer
);
router.post('/timer/pause', requirePermissions(PERMISSIONS.TIME_ENTRY_CREATE), pauseTimer);
router.post('/timer/resume', requirePermissions(PERMISSIONS.TIME_ENTRY_CREATE), resumeTimer);
router.post(
  '/timer/stop',
  requirePermissions(PERMISSIONS.TIME_ENTRY_CREATE),
  validateRequest({ body: stopTimerSchema }),
  stopTimer
);

router.get('/summary', requirePermissions(PERMISSIONS.TIME_ENTRY_READ), getTimeSummary);
router.get(
  '/entries',
  requirePermissions(PERMISSIONS.TIME_ENTRY_READ),
  validateRequest({ query: listTimeEntriesQuerySchema }),
  listTimeEntries
);
router.post(
  '/entries',
  requirePermissions(PERMISSIONS.TIME_ENTRY_CREATE),
  validateRequest({ body: createManualTimeEntrySchema }),
  createManualTimeEntry
);
router.patch(
  '/entries/:id',
  requirePermissions(PERMISSIONS.TIME_ENTRY_UPDATE),
  validateRequest({ params: objectIdParamSchema, body: updateTimeEntrySchema }),
  updateTimeEntry
);
router.patch(
  '/entries/:id/review',
  requirePermissions(PERMISSIONS.TIME_ENTRY_APPROVE),
  validateRequest({ params: objectIdParamSchema, body: reviewTimeEntrySchema }),
  reviewTimeEntry
);

export default router;
