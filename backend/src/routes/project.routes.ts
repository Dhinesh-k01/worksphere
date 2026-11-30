import { Router } from 'express';
import {
  addProjectAttachment,
  createProject,
  getProjectById,
  listProjects,
  updateProject,
} from '../controllers/project.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { requirePermissions } from '../middlewares/rbac.middleware.js';
import { validateRequest } from '../middlewares/validate.middleware.js';
import { objectIdParamSchema } from '../validators/common.validator.js';
import {
  addProjectAttachmentSchema,
  createProjectSchema,
  listProjectsQuerySchema,
  updateProjectSchema,
} from '../validators/project.validator.js';

const router = Router();

router.use(authenticate);

router.get(
  '/',
  requirePermissions('project.read'),
  validateRequest({ query: listProjectsQuerySchema }),
  listProjects
);
router.get(
  '/:id',
  requirePermissions('project.read'),
  validateRequest({ params: objectIdParamSchema }),
  getProjectById
);
router.post(
  '/',
  requirePermissions('project.create'),
  validateRequest({ body: createProjectSchema }),
  createProject
);
router.patch(
  '/:id',
  requirePermissions('project.update'),
  validateRequest({ params: objectIdParamSchema, body: updateProjectSchema }),
  updateProject
);
router.post(
  '/:id/attachments',
  requirePermissions('project.update'),
  validateRequest({ params: objectIdParamSchema, body: addProjectAttachmentSchema }),
  addProjectAttachment
);

export default router;
