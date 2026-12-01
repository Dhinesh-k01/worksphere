import { Router } from 'express';
import { PERMISSIONS } from '../config/permissions.js';
import {
  generateTimesheet,
  getTimesheetById,
  listTimesheets,
  reopenTimesheet,
  reviewTimesheet,
  submitTimesheet,
} from '../controllers/timesheet.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { requirePermissions } from '../middlewares/rbac.middleware.js';
import { validateRequest } from '../middlewares/validate.middleware.js';
import { objectIdParamSchema } from '../validators/common.validator.js';
import {
  generateTimesheetSchema,
  listTimesheetsQuerySchema,
  reopenTimesheetSchema,
  reviewTimesheetSchema,
  submitTimesheetSchema,
} from '../validators/timesheet.validator.js';

const router = Router();

router.use(authenticate);

router.get(
  '/',
  requirePermissions(PERMISSIONS.TIMESHEET_READ),
  validateRequest({ query: listTimesheetsQuerySchema }),
  listTimesheets
);

router.get(
  '/:id',
  requirePermissions(PERMISSIONS.TIMESHEET_READ),
  validateRequest({ params: objectIdParamSchema }),
  getTimesheetById
);

router.post(
  '/generate',
  requirePermissions(PERMISSIONS.TIMESHEET_SUBMIT),
  validateRequest({ body: generateTimesheetSchema }),
  generateTimesheet
);

router.post(
  '/:id/submit',
  requirePermissions(PERMISSIONS.TIMESHEET_SUBMIT),
  validateRequest({ params: objectIdParamSchema, body: submitTimesheetSchema }),
  submitTimesheet
);

router.patch(
  '/:id/review',
  requirePermissions(PERMISSIONS.TIMESHEET_APPROVE),
  validateRequest({ params: objectIdParamSchema, body: reviewTimesheetSchema }),
  reviewTimesheet
);

router.post(
  '/:id/reopen',
  requirePermissions(PERMISSIONS.TIMESHEET_APPROVE),
  validateRequest({ params: objectIdParamSchema, body: reopenTimesheetSchema }),
  reopenTimesheet
);

export default router;
