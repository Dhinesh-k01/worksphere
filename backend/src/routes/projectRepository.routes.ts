import { Router } from 'express';
import { z } from 'zod';
import { PERMISSIONS } from '../config/permissions.js';
import {
  addDocumentVersion,
  createDocument,
  createFolder,
  getDocumentDownloadUrl,
  listDocuments,
  listFolders,
  updateDocument,
} from '../controllers/projectRepository.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { requirePermissions } from '../middlewares/rbac.middleware.js';
import { validateRequest } from '../middlewares/validate.middleware.js';
import { objectIdParamSchema, objectIdSchema } from '../validators/common.validator.js';
import {
  addDocumentVersionSchema,
  createDocumentSchema,
  createFolderSchema,
  listDocumentsQuerySchema,
  updateDocumentSchema,
} from '../validators/projectRepository.validator.js';

const router = Router();

router.use(authenticate);

router.get(
  '/folders',
  requirePermissions(PERMISSIONS.DOCUMENT_READ),
  validateRequest({ query: z.object({ projectId: objectIdSchema }) }),
  listFolders
);

router.post(
  '/folders',
  requirePermissions(PERMISSIONS.DOCUMENT_UPLOAD),
  validateRequest({ body: createFolderSchema }),
  createFolder
);

router.get(
  '/documents',
  requirePermissions(PERMISSIONS.DOCUMENT_READ),
  validateRequest({ query: listDocumentsQuerySchema }),
  listDocuments
);

router.post(
  '/documents',
  requirePermissions(PERMISSIONS.DOCUMENT_UPLOAD),
  validateRequest({ body: createDocumentSchema }),
  createDocument
);

router.post(
  '/documents/:id/versions',
  requirePermissions(PERMISSIONS.DOCUMENT_UPLOAD),
  validateRequest({ params: objectIdParamSchema, body: addDocumentVersionSchema }),
  addDocumentVersion
);

router.patch(
  '/documents/:id',
  requirePermissions(PERMISSIONS.DOCUMENT_MANAGE),
  validateRequest({ params: objectIdParamSchema, body: updateDocumentSchema }),
  updateDocument
);

router.get(
  '/documents/:id/download',
  requirePermissions(PERMISSIONS.DOCUMENT_READ),
  validateRequest({ params: objectIdParamSchema }),
  getDocumentDownloadUrl
);

export default router;
