import { Router } from 'express';
import {
  exportReportCsv,
  getAnalyticsOverview,
  getEnterpriseAnalytics,
} from '../controllers/report.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { requirePermissions } from '../middlewares/rbac.middleware.js';
import { validateRequest } from '../middlewares/validate.middleware.js';
import {
  exportReportQuerySchema,
  reportFilterQuerySchema,
} from '../validators/report.validator.js';

const router = Router();

router.use(authenticate, requirePermissions('reports.read'));

router.get(
  '/overview',
  validateRequest({ query: reportFilterQuerySchema }),
  getAnalyticsOverview
);
router.get(
  '/enterprise',
  validateRequest({ query: reportFilterQuerySchema }),
  getEnterpriseAnalytics
);
router.get(
  '/export',
  validateRequest({ query: exportReportQuerySchema }),
  exportReportCsv
);

export default router;
