import { Router } from 'express';
import {
  addTaskAttachment,
  addTaskCollaborator,
  addTaskComment,
  createTask,
  getTaskAllowedTransitions,
  getTaskAssignmentHistory,
  getTaskById,
  getTaskStatusHistory,
  listTasks,
  removeTaskCollaborator,
  updateTask,
  updateTaskStatus,
} from '../controllers/task.controller.js';
import { PERMISSIONS } from '../config/permissions.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { requirePermissions } from '../middlewares/rbac.middleware.js';
import { validateRequest } from '../middlewares/validate.middleware.js';
import { objectIdParamSchema } from '../validators/common.validator.js';
import {
  addTaskAttachmentSchema,
  addTaskCollaboratorSchema,
  addTaskCommentSchema,
  createTaskSchema,
  listTasksQuerySchema,
  taskCollaboratorParamSchema,
  updateTaskSchema,
  updateTaskStatusSchema,
} from '../validators/task.validator.js';

const router = Router();

router.use(authenticate);

router.get(
  '/',
  requirePermissions('task.read'),
  validateRequest({ query: listTasksQuerySchema }),
  listTasks
);
router.get(
  '/:id',
  requirePermissions('task.read'),
  validateRequest({ params: objectIdParamSchema }),
  getTaskById
);
router.post(
  '/',
  requirePermissions('task.create'),
  validateRequest({ body: createTaskSchema }),
  createTask
);
router.patch(
  '/:id',
  requirePermissions('task.update'),
  validateRequest({ params: objectIdParamSchema, body: updateTaskSchema }),
  updateTask
);
router.get(
  '/:id/history',
  requirePermissions('task.read', PERMISSIONS.TASK_HISTORY_READ),
  validateRequest({ params: objectIdParamSchema }),
  getTaskStatusHistory
);
router.get(
  '/:id/transitions',
  requirePermissions('task.read'),
  validateRequest({ params: objectIdParamSchema }),
  getTaskAllowedTransitions
);
router.patch(
  '/:id/status',
  requirePermissions(PERMISSIONS.TASK_STATUS_UPDATE),
  validateRequest({ params: objectIdParamSchema, body: updateTaskStatusSchema }),
  updateTaskStatus
);
router.post(
  '/:id/comments',
  requirePermissions('task.read'),
  validateRequest({ params: objectIdParamSchema, body: addTaskCommentSchema }),
  addTaskComment
);
router.post(
  '/:id/attachments',
  requirePermissions('task.update'),
  validateRequest({ params: objectIdParamSchema, body: addTaskAttachmentSchema }),
  addTaskAttachment
);
router.get(
  '/:id/assignment-history',
  requirePermissions('task.read'),
  validateRequest({ params: objectIdParamSchema }),
  getTaskAssignmentHistory
);
router.post(
  '/:id/collaborators',
  requirePermissions('task.update'),
  validateRequest({ params: objectIdParamSchema, body: addTaskCollaboratorSchema }),
  addTaskCollaborator
);
router.delete(
  '/:id/collaborators/:employeeId',
  requirePermissions('task.update'),
  validateRequest({ params: taskCollaboratorParamSchema }),
  removeTaskCollaborator
);

export default router;
