import { Router } from 'express';
import {
  getEnums,
  getLeaveTypes,
  getMenuRegistry,
  getPermissions,
  getRoles,
} from '../controllers/meta.controller.js';
import { validateRequest } from '../middlewares/validate.middleware.js';
import { paginationQuerySchema } from '../validators/common.validator.js';

const router = Router();

router.get('/enums', getEnums);
router.get('/menus', getMenuRegistry);
router.get('/leave-types', getLeaveTypes);
router.get('/roles', getRoles);
router.get(
  '/permissions',
  validateRequest({ query: paginationQuerySchema }),
  getPermissions
);

export default router;
