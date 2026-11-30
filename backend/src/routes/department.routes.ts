import { Router } from 'express';
import {
  createDepartment,
  getDepartmentById,
  listDepartments,
  updateDepartment,
} from '../controllers/department.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { requirePermissions } from '../middlewares/rbac.middleware.js';
import { validateRequest } from '../middlewares/validate.middleware.js';
import { objectIdParamSchema } from '../validators/common.validator.js';
import {
  createDepartmentSchema,
  listDepartmentsQuerySchema,
  updateDepartmentSchema,
} from '../validators/department.validator.js';

const router = Router();

router.use(authenticate);

router.get(
  '/',
  requirePermissions('department.read'),
  validateRequest({ query: listDepartmentsQuerySchema }),
  listDepartments
);
router.get(
  '/:id',
  requirePermissions('department.read'),
  validateRequest({ params: objectIdParamSchema }),
  getDepartmentById
);
router.post(
  '/',
  requirePermissions('department.create'),
  validateRequest({ body: createDepartmentSchema }),
  createDepartment
);
router.patch(
  '/:id',
  requirePermissions('department.update'),
  validateRequest({ params: objectIdParamSchema, body: updateDepartmentSchema }),
  updateDepartment
);

export default router;
