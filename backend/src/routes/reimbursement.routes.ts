import { Router } from 'express';
import { PERMISSIONS } from '../config/permissions.js';
import {
  createReimbursement,
  getReimbursementSummary,
  listReimbursements,
  payReimbursement,
  reviewReimbursement,
  submitReimbursement,
} from '../controllers/reimbursement.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { requirePermissions } from '../middlewares/rbac.middleware.js';
import { validateRequest } from '../middlewares/validate.middleware.js';
import { objectIdParamSchema } from '../validators/common.validator.js';
import {
  createReimbursementSchema,
  listReimbursementsQuerySchema,
  payReimbursementSchema,
  reviewReimbursementSchema,
} from '../validators/reimbursement.validator.js';

const router = Router();

router.use(authenticate);

router.get(
  '/',
  requirePermissions(PERMISSIONS.REIMBURSEMENT_READ),
  validateRequest({ query: listReimbursementsQuerySchema }),
  listReimbursements
);

router.get(
  '/summary',
  requirePermissions(PERMISSIONS.REIMBURSEMENT_READ),
  getReimbursementSummary
);

router.post(
  '/',
  requirePermissions(PERMISSIONS.REIMBURSEMENT_CREATE),
  validateRequest({ body: createReimbursementSchema }),
  createReimbursement
);

router.post(
  '/:id/submit',
  requirePermissions(PERMISSIONS.REIMBURSEMENT_CREATE),
  validateRequest({ params: objectIdParamSchema }),
  submitReimbursement
);

router.patch(
  '/:id/review',
  requirePermissions(PERMISSIONS.REIMBURSEMENT_APPROVE),
  validateRequest({ params: objectIdParamSchema, body: reviewReimbursementSchema }),
  reviewReimbursement
);

router.post(
  '/:id/pay',
  requirePermissions(PERMISSIONS.REIMBURSEMENT_PAY),
  validateRequest({ params: objectIdParamSchema, body: payReimbursementSchema }),
  payReimbursement
);

export default router;
