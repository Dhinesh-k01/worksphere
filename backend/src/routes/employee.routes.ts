import { Router } from 'express';
import {
  addEmployeeDocument,
  createEmployee,
  deactivateEmployee,
  getEmployeeById,
  listEmployees,
  removeEmployeeDocument,
  updateEmployee,
} from '../controllers/employee.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { requirePermissions } from '../middlewares/rbac.middleware.js';
import { validateRequest } from '../middlewares/validate.middleware.js';
import { objectIdParamSchema } from '../validators/common.validator.js';
import {
  addEmployeeDocumentSchema,
  createEmployeeSchema,
  employeeDocParamSchema,
  listEmployeesQuerySchema,
  updateEmployeeSchema,
} from '../validators/employee.validator.js';

const router = Router();

router.use(authenticate);

router.get(
  '/',
  requirePermissions('employee.read'),
  validateRequest({ query: listEmployeesQuerySchema }),
  listEmployees
);
router.get(
  '/:id',
  requirePermissions('employee.read'),
  validateRequest({ params: objectIdParamSchema }),
  getEmployeeById
);
router.post(
  '/',
  requirePermissions('employee.create'),
  validateRequest({ body: createEmployeeSchema }),
  createEmployee
);
router.patch(
  '/:id',
  requirePermissions('employee.update'),
  validateRequest({ params: objectIdParamSchema, body: updateEmployeeSchema }),
  updateEmployee
);
router.patch(
  '/:id/deactivate',
  requirePermissions('employee.delete'),
  validateRequest({ params: objectIdParamSchema }),
  deactivateEmployee
);
router.post(
  '/:id/documents',
  requirePermissions('employee.update'),
  validateRequest({ params: objectIdParamSchema, body: addEmployeeDocumentSchema }),
  addEmployeeDocument
);
router.delete(
  '/:id/documents/:docId',
  requirePermissions('employee.update'),
  validateRequest({ params: employeeDocParamSchema }),
  removeEmployeeDocument
);

export default router;
