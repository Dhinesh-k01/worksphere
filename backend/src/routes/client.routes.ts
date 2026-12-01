import { Router } from 'express';
import { PERMISSIONS } from '../config/permissions.js';
import {
  addClientDocument,
  addClientNote,
  createClient,
  exportClients,
  getClientById,
  getClientHistory,
  getClientProjects,
  listClients,
  updateClient,
  updateClientStatus,
} from '../controllers/client.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { requirePermissions } from '../middlewares/rbac.middleware.js';
import { validateRequest } from '../middlewares/validate.middleware.js';
import {
  addClientDocumentSchema,
  addClientNoteSchema,
  createClientSchema,
  listClientsQuerySchema,
  updateClientSchema,
  updateClientStatusSchema,
} from '../validators/client.validator.js';
import { objectIdParamSchema } from '../validators/common.validator.js';

const router = Router();

router.use(authenticate);

router.get(
  '/',
  requirePermissions(PERMISSIONS.CLIENT_READ),
  validateRequest({ query: listClientsQuerySchema }),
  listClients
);

router.get(
  '/export',
  requirePermissions(PERMISSIONS.CLIENT_EXPORT),
  validateRequest({ query: listClientsQuerySchema }),
  exportClients
);

router.get(
  '/:id',
  requirePermissions(PERMISSIONS.CLIENT_READ),
  validateRequest({ params: objectIdParamSchema }),
  getClientById
);

router.get(
  '/:id/projects',
  requirePermissions(PERMISSIONS.CLIENT_READ),
  validateRequest({ params: objectIdParamSchema }),
  getClientProjects
);

router.get(
  '/:id/history',
  requirePermissions(PERMISSIONS.CLIENT_READ),
  validateRequest({ params: objectIdParamSchema }),
  getClientHistory
);

router.post(
  '/',
  requirePermissions(PERMISSIONS.CLIENT_CREATE),
  validateRequest({ body: createClientSchema }),
  createClient
);

router.patch(
  '/:id',
  requirePermissions(PERMISSIONS.CLIENT_UPDATE),
  validateRequest({ params: objectIdParamSchema, body: updateClientSchema }),
  updateClient
);

router.patch(
  '/:id/status',
  requirePermissions(PERMISSIONS.CLIENT_UPDATE),
  validateRequest({ params: objectIdParamSchema, body: updateClientStatusSchema }),
  updateClientStatus
);

router.post(
  '/:id/notes',
  requirePermissions(PERMISSIONS.CLIENT_UPDATE),
  validateRequest({ params: objectIdParamSchema, body: addClientNoteSchema }),
  addClientNote
);

router.post(
  '/:id/documents',
  requirePermissions(PERMISSIONS.CLIENT_UPDATE),
  validateRequest({ params: objectIdParamSchema, body: addClientDocumentSchema }),
  addClientDocument
);

export default router;
