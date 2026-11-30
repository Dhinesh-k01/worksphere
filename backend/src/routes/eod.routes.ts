import { Router } from 'express';
import { PERMISSIONS } from '../config/permissions.js';
import {
  getEodPreview,
  getEodReport,
  listEodReports,
  retryEodReport,
} from '../controllers/eod.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { requireAnyPermission, requirePermissions } from '../middlewares/rbac.middleware.js';
import { validateRequest } from '../middlewares/validate.middleware.js';
import { objectIdParamSchema } from '../validators/common.validator.js';
import { listEodReportsQuerySchema } from '../validators/eod.validator.js';

const router = Router();

router.use(authenticate);
const canReadEod = requireAnyPermission(
  PERMISSIONS.EOD_READ,
  PERMISSIONS.EOD_READ_TEAM,
  PERMISSIONS.EOD_READ_ALL
);

router.get('/preview', requirePermissions('attendance.checkin'), getEodPreview);
router.get(
  '/reports',
  canReadEod,
  validateRequest({ query: listEodReportsQuerySchema }),
  listEodReports
);
router.get('/reports/:id', canReadEod, validateRequest({ params: objectIdParamSchema }), getEodReport);
router.post(
  '/reports/:id/retry',
  requirePermissions(PERMISSIONS.EOD_MANAGE),
  validateRequest({ params: objectIdParamSchema }),
  retryEodReport
);

export default router;
