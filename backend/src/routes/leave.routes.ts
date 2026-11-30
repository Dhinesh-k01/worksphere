import { Router } from 'express';
import { PERMISSIONS } from '../config/permissions.js';
import {
  adjustLeaveBalance,
  approveLeaveRequest,
  cancelLeaveRequest,
  getEmployeeLeaveBalances,
  getEmployeeLeaveHistory,
  getLeaveBalanceTransactions,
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
  adjustBalanceSchema,
  balanceYearQuerySchema,
  cancelLeaveRequestSchema,
  createLeaveRequestSchema,
  employeeIdParamSchema,
  employeeLeaveHistoryQuerySchema,
  listLeaveRequestsQuerySchema,
  reviewLeaveRequestSchema,
} from '../validators/leave.validator.js';

const router = Router();

router.use(authenticate);

router.get(
  '/balances',
  requirePermissions('leave.read'),
  validateRequest({ query: balanceYearQuerySchema }),
  getMyLeaveBalances
);
router.patch(
  '/balances/:id/adjust',
  requirePermissions(PERMISSIONS.LEAVE_BALANCE_MANAGE),
  validateRequest({ params: objectIdParamSchema, body: adjustBalanceSchema }),
  adjustLeaveBalance
);
router.get(
  '/balances/:id/transactions',
  requirePermissions('leave.read'),
  validateRequest({ params: objectIdParamSchema }),
  getLeaveBalanceTransactions
);
// Employee profile endpoints: the service allows self access or leave.balance.read.
router.get(
  '/employees/:employeeId/balances',
  requirePermissions('leave.read'),
  validateRequest({ params: employeeIdParamSchema, query: balanceYearQuerySchema }),
  getEmployeeLeaveBalances
);
router.get(
  '/employees/:employeeId/history',
  requirePermissions('leave.read'),
  validateRequest({ params: employeeIdParamSchema, query: employeeLeaveHistoryQuerySchema }),
  getEmployeeLeaveHistory
);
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
  requirePermissions(PERMISSIONS.LEAVE_APPROVE),
  validateRequest({ params: objectIdParamSchema, body: reviewLeaveRequestSchema }),
  approveLeaveRequest
);
router.patch(
  '/requests/:id/reject',
  requirePermissions(PERMISSIONS.LEAVE_APPROVE),
  validateRequest({ params: objectIdParamSchema, body: reviewLeaveRequestSchema }),
  rejectLeaveRequest
);
router.patch(
  '/requests/:id/cancel',
  requirePermissions('leave.apply'),
  validateRequest({ params: objectIdParamSchema, body: cancelLeaveRequestSchema }),
  cancelLeaveRequest
);

export default router;
