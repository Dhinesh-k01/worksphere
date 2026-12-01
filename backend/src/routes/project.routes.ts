import { Router } from 'express';
import {
  addProjectAttachment,
  addProjectMembers,
  createProject,
  createProjectMilestone,
  deleteProjectMilestone,
  getProjectAnalytics,
  getProjectById,
  listEligibleProjectMembers,
  listProjectMilestones,
  listProjects,
  removeProjectMember,
  updateProject,
  updateProjectMilestone,
} from '../controllers/project.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { requirePermissions } from '../middlewares/rbac.middleware.js';
import { validateRequest } from '../middlewares/validate.middleware.js';
import { objectIdParamSchema } from '../validators/common.validator.js';
import {
  addProjectAttachmentSchema,
  addProjectMembersSchema,
  createMilestoneSchema,
  createProjectSchema,
  eligibleMembersQuerySchema,
  listProjectsQuerySchema,
  milestoneParamSchema,
  removeProjectMemberParamSchema,
  updateMilestoneSchema,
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
router.get(
  '/:id/eligible-members',
  requirePermissions('project.read'),
  validateRequest({ params: objectIdParamSchema, query: eligibleMembersQuerySchema }),
  listEligibleProjectMembers
);
router.post(
  '/:id/members',
  requirePermissions('project.read'),
  validateRequest({ params: objectIdParamSchema, body: addProjectMembersSchema }),
  addProjectMembers
);
router.delete(
  '/:id/members/:employeeId',
  requirePermissions('project.read'),
  validateRequest({ params: removeProjectMemberParamSchema }),
  removeProjectMember
);

router.get(
  '/:id/analytics',
  requirePermissions('project.read'),
  validateRequest({ params: objectIdParamSchema }),
  getProjectAnalytics
);

router.get(
  '/:id/milestones',
  requirePermissions('project.read'),
  validateRequest({ params: objectIdParamSchema }),
  listProjectMilestones
);

router.post(
  '/:id/milestones',
  requirePermissions('project.update'),
  validateRequest({ params: objectIdParamSchema, body: createMilestoneSchema }),
  createProjectMilestone
);

router.patch(
  '/:id/milestones/:milestoneId',
  requirePermissions('project.update'),
  validateRequest({ params: milestoneParamSchema, body: updateMilestoneSchema }),
  updateProjectMilestone
);

router.delete(
  '/:id/milestones/:milestoneId',
  requirePermissions('project.update'),
  validateRequest({ params: milestoneParamSchema }),
  deleteProjectMilestone
);

export default router;
