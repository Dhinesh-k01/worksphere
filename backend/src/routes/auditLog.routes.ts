import { Router } from 'express';
import { listAuditLogs } from '../controllers/auditLog.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { requirePermissions } from '../middlewares/rbac.middleware.js';
import { validateRequest } from '../middlewares/validate.middleware.js';
import { paginationQuerySchema } from '../validators/common.validator.js';

const router = Router();

router.use(authenticate, requirePermissions('audit.read'));

router.get('/', validateRequest({ query: paginationQuerySchema }), listAuditLogs);

export default router;
