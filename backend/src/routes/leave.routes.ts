import { Router } from 'express';
import {
  approveLeaveRequest,
  cancelLeaveRequest,
  getMyLeaveBalances,
  listLeaveRequests,
  rejectLeaveRequest,
  submitLeaveRequest,
} from '../controllers/leave.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { requirePermissions } from '../middlewares/rbac.middleware.js';
import { validateRequest } from '../middlewares/validate.middleware.js';
import { objectIdParamSchema } from '../validators/common.validator.js';
import {
  createLeaveRequestSchema,
  listLeaveRequestsQuerySchema,
  reviewLeaveRequestSchema,
} from '../validators/leave.validator.js';

const router = Router();

router.use(authenticate);

router.get('/balances', requirePermissions('leave.read'), getMyLeaveBalances);
router.get(
  '/requests',
  requirePermissions('leave.read'),
  validateRequest({ query: listLeaveRequestsQuerySchema }),
  listLeaveRequests
);
router.post(
  '/requests',
  requirePermissions('leave.apply'),
  validateRequest({ body: createLeaveRequestSchema }),
  submitLeaveRequest
);
router.patch(
  '/requests/:id/approve',
  requirePermissions('leave.approve'),
  validateRequest({ params: objectIdParamSchema, body: reviewLeaveRequestSchema }),
  approveLeaveRequest
);
router.patch(
  '/requests/:id/reject',
  requirePermissions('leave.approve'),
  validateRequest({ params: objectIdParamSchema, body: reviewLeaveRequestSchema }),
  rejectLeaveRequest
);
router.patch(
  '/requests/:id/cancel',
  requirePermissions('leave.apply'),
  validateRequest({ params: objectIdParamSchema }),
  cancelLeaveRequest
);

export default router;
