import { Router } from 'express';
import {
  assignRolePermissions,
  createRole,
  getRoleById,
  listRoles,
  updateRole,
} from '../controllers/role.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { requirePermissions } from '../middlewares/rbac.middleware.js';
import { validateRequest } from '../middlewares/validate.middleware.js';
import { objectIdParamSchema } from '../validators/common.validator.js';
import {
  createRoleSchema,
  updateRolePermissionsSchema,
  updateRoleSchema,
} from '../validators/role.validator.js';

const router = Router();

router.use(authenticate, requirePermissions('roles.manage'));

router.get('/', listRoles);
router.get('/:id', validateRequest({ params: objectIdParamSchema }), getRoleById);
router.post('/', validateRequest({ body: createRoleSchema }), createRole);
router.patch(
  '/:id',
  validateRequest({ params: objectIdParamSchema, body: updateRoleSchema }),
  updateRole
);
router.put(
  '/:id/permissions',
  validateRequest({ params: objectIdParamSchema, body: updateRolePermissionsSchema }),
  assignRolePermissions
);

export default router;
