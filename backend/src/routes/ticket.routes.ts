import { Router } from 'express';
import { PERMISSIONS } from '../config/permissions.js';
import {
  addTicketComment,
  assignTicket,
  createTicket,
  escalateTicket,
  getTicketById,
  listTickets,
  updateTicket,
} from '../controllers/ticket.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { requirePermissions } from '../middlewares/rbac.middleware.js';
import { validateRequest } from '../middlewares/validate.middleware.js';
import { objectIdParamSchema } from '../validators/common.validator.js';
import {
  addTicketCommentSchema,
  assignTicketSchema,
  createTicketSchema,
  escalateTicketSchema,
  listTicketsQuerySchema,
  updateTicketSchema,
} from '../validators/ticket.validator.js';

const router = Router();

router.use(authenticate);

router.get(
  '/',
  requirePermissions(PERMISSIONS.TICKET_READ),
  validateRequest({ query: listTicketsQuerySchema }),
  listTickets
);

router.get(
  '/:id',
  requirePermissions(PERMISSIONS.TICKET_READ),
  validateRequest({ params: objectIdParamSchema }),
  getTicketById
);

router.post(
  '/',
  requirePermissions(PERMISSIONS.TICKET_CREATE),
  validateRequest({ body: createTicketSchema }),
  createTicket
);

router.patch(
  '/:id',
  requirePermissions(PERMISSIONS.TICKET_UPDATE),
  validateRequest({ params: objectIdParamSchema, body: updateTicketSchema }),
  updateTicket
);

router.patch(
  '/:id/assign',
  requirePermissions(PERMISSIONS.TICKET_ASSIGN),
  validateRequest({ params: objectIdParamSchema, body: assignTicketSchema }),
  assignTicket
);

router.post(
  '/:id/escalate',
  requirePermissions(PERMISSIONS.TICKET_ASSIGN),
  validateRequest({ params: objectIdParamSchema, body: escalateTicketSchema }),
  escalateTicket
);

router.post(
  '/:id/comments',
  requirePermissions(PERMISSIONS.TICKET_READ),
  validateRequest({ params: objectIdParamSchema, body: addTicketCommentSchema }),
  addTicketComment
);

export default router;
