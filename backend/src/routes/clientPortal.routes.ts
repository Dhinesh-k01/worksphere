import { Router } from 'express';
import { PERMISSIONS } from '../config/permissions.js';
import {
  addPortalTicketComment,
  createPortalTicket,
  downloadPortalDocument,
  getPortalOverview,
  listPortalDocuments,
  listPortalTickets,
  provisionPortalUser,
} from '../controllers/clientPortal.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { requirePermissions } from '../middlewares/rbac.middleware.js';
import { validateRequest } from '../middlewares/validate.middleware.js';
import {
  addClientCommentSchema,
  clientPortalQuerySchema,
  createClientTicketSchema,
  provisionClientUserSchema,
} from '../validators/clientPortal.validator.js';
import { objectIdParamSchema } from '../validators/common.validator.js';

const router = Router();

router.use(authenticate);

router.get(
  '/overview',
  requirePermissions(PERMISSIONS.CLIENT_PORTAL_VIEW),
  validateRequest({ query: clientPortalQuerySchema }),
  getPortalOverview
);

router.get(
  '/documents',
  requirePermissions(PERMISSIONS.CLIENT_PORTAL_DOCUMENTS),
  validateRequest({ query: clientPortalQuerySchema }),
  listPortalDocuments
);

router.get(
  '/documents/:id/download',
  requirePermissions(PERMISSIONS.CLIENT_PORTAL_DOCUMENTS),
  validateRequest({ params: objectIdParamSchema, query: clientPortalQuerySchema }),
  downloadPortalDocument
);

router.get(
  '/tickets',
  requirePermissions(PERMISSIONS.CLIENT_PORTAL_TICKETS),
  validateRequest({ query: clientPortalQuerySchema }),
  listPortalTickets
);

router.post(
  '/tickets',
  requirePermissions(PERMISSIONS.CLIENT_PORTAL_TICKETS),
  validateRequest({ body: createClientTicketSchema }),
  createPortalTicket
);

router.post(
  '/tickets/:id/comments',
  requirePermissions(PERMISSIONS.CLIENT_PORTAL_TICKETS),
  validateRequest({ params: objectIdParamSchema, body: addClientCommentSchema }),
  addPortalTicketComment
);

router.post(
  '/users',
  requirePermissions(PERMISSIONS.CLIENT_PORTAL_MANAGE),
  validateRequest({ body: provisionClientUserSchema }),
  provisionPortalUser
);

export default router;
