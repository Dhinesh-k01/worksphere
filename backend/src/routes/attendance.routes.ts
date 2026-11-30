import { Router } from 'express';
import {
  checkIn,
  checkOut,
  getTodayAttendance,
  listAttendance,
} from '../controllers/attendance.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { requirePermissions } from '../middlewares/rbac.middleware.js';
import { validateRequest } from '../middlewares/validate.middleware.js';
import {
  checkInSchema,
  checkOutSchema,
  listAttendanceQuerySchema,
} from '../validators/attendance.validator.js';

const router = Router();

router.use(authenticate);

router.get('/today', requirePermissions('attendance.read'), getTodayAttendance);
router.get(
  '/',
  requirePermissions('attendance.read'),
  validateRequest({ query: listAttendanceQuerySchema }),
  listAttendance
);
router.post(
  '/check-in',
  requirePermissions('attendance.checkin'),
  validateRequest({ body: checkInSchema }),
  checkIn
);
router.post(
  '/check-out',
  requirePermissions('attendance.checkin'),
  validateRequest({ body: checkOutSchema }),
  checkOut
);

export default router;
