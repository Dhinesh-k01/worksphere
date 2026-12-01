import { Router } from 'express';
import { PERMISSIONS } from '../config/permissions.js';
import {
  createAssignment,
  getAssignmentById,
  getEmployeeCapacity,
  getResourceCapacityOverview,
  listAssignments,
  updateAssignment,
} from '../controllers/projectAssignment.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { requirePermissions } from '../middlewares/rbac.middleware.js';
import { validateRequest } from '../middlewares/validate.middleware.js';
import { objectIdParamSchema, objectIdSchema } from '../validators/common.validator.js';
import {
  createAssignmentSchema,
  listAssignmentsQuerySchema,
  resourceCapacityQuerySchema,
  updateAssignmentSchema,
} from '../validators/projectAssignment.validator.js';
import { z } from 'zod';

const router = Router();

router.use(authenticate);

router.get(
  '/',
  requirePermissions(PERMISSIONS.PROJECT_ASSIGNMENT_READ),
  validateRequest({ query: listAssignmentsQuerySchema }),
  listAssignments
);

router.get(
  '/capacity',
  requirePermissions(PERMISSIONS.PROJECT_ASSIGNMENT_READ),
  validateRequest({ query: resourceCapacityQuerySchema }),
  getResourceCapacityOverview
);

router.get(
  '/employee/:employeeId/capacity',
  requirePermissions(PERMISSIONS.PROJECT_ASSIGNMENT_READ),
  validateRequest({ params: z.object({ employeeId: objectIdSchema }) }),
  getEmployeeCapacity
);

router.get(
  '/:id',
  requirePermissions(PERMISSIONS.PROJECT_ASSIGNMENT_READ),
  validateRequest({ params: objectIdParamSchema }),
  getAssignmentById
);

router.post(
  '/',
  requirePermissions(PERMISSIONS.PROJECT_ASSIGNMENT_MANAGE),
  validateRequest({ body: createAssignmentSchema }),
  createAssignment
);

router.patch(
  '/:id',
  requirePermissions(PERMISSIONS.PROJECT_ASSIGNMENT_MANAGE),
  validateRequest({ params: objectIdParamSchema, body: updateAssignmentSchema }),
  updateAssignment
);

export default router;
