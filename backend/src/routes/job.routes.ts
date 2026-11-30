import { Router } from 'express';
import {
  getJobDetails,
  listQueueStats,
  triggerBulkEmployeeImport,
  triggerReportGeneration,
} from '../controllers/job.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { requirePermissions } from '../middlewares/rbac.middleware.js';
import { validateRequest } from '../middlewares/validate.middleware.js';
import {
  bulkImportEmployeesSchema,
  enqueueReportSchema,
} from '../validators/job.validator.js';

const router = Router();

router.use(authenticate);

router.get('/queues/stats', requirePermissions('reports.read'), listQueueStats);
router.post(
  '/bulk-import/employees',
  requirePermissions('employee.create'),
  validateRequest({ body: bulkImportEmployeesSchema }),
  triggerBulkEmployeeImport
);
router.post(
  '/reports',
  requirePermissions('reports.read'),
  validateRequest({ body: enqueueReportSchema }),
  triggerReportGeneration
);
router.get('/:queueName/:jobId', getJobDetails);

export default router;
