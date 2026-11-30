import { Router } from 'express';
import {
  presignUpload,
  presignUploadSchema,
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

export default router;
