import { Router } from 'express';
import {
  getStorageStatus,
  presignUpload,
  presignUploadSchema,
  uploadLocal,
  uploadLocalSchema,
} from '../controllers/storage.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { validateRequest } from '../middlewares/validate.middleware.js';

const router = Router();

router.post(
  '/presign-upload',
  authenticate,
  validateRequest({ body: presignUploadSchema }),
  presignUpload
);

router.post(
  '/upload-local',
  authenticate,
  validateRequest({ body: uploadLocalSchema }),
  uploadLocal
);

router.get('/status', authenticate, getStorageStatus);

export default router;
