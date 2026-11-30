import { Router } from 'express';
import { assignUserRoles, listUsers } from '../controllers/role.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { requireAnyPermission } from '../middlewares/rbac.middleware.js';
import { validateRequest } from '../middlewares/validate.middleware.js';
import {
  objectIdParamSchema,
} from '../validators/common.validator.js';
import { assignUserRolesSchema, listUsersQuerySchema } from '../validators/role.validator.js';

const router = Router();

router.use(authenticate, requireAnyPermission('users.manage', 'roles.manage'));

router.get('/', validateRequest({ query: listUsersQuerySchema }), listUsers);
router.put(
  '/:id/roles',
  validateRequest({ params: objectIdParamSchema, body: assignUserRolesSchema }),
  assignUserRoles
);

export default router;
