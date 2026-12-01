import { Router } from 'express';
import {
  changePassword,
  forgotPassword,
  getCsrfToken,
  getMe,
  login,
  logout,
  refresh,
  resetPassword,
  updateProfile,
} from '../controllers/auth.controller.js';
import { authenticate, verifyCsrf } from '../middlewares/auth.middleware.js';
import { authRateLimiter } from '../middlewares/rateLimit.middleware.js';
import { validateRequest } from '../middlewares/validate.middleware.js';
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  resetPasswordSchema,
  updateProfileSchema,
} from '../validators/auth.validator.js';

const router = Router();

router.get('/csrf-token', getCsrfToken);
router.post('/register', (_req, res) => {
  res.status(403).json({
    success: false,
    message: 'Public registration is disabled. WorkSphere is invitation-only.',
  });
});
router.post(
  '/login',
  authRateLimiter,
  validateRequest({ body: loginSchema }),
  login
);
router.post('/refresh', verifyCsrf, refresh);
router.post('/logout', verifyCsrf, logout);
router.post(
  '/forgot-password',
  authRateLimiter,
  validateRequest({ body: forgotPasswordSchema }),
  forgotPassword
);
router.post(
  '/reset-password',
  authRateLimiter,
  validateRequest({ body: resetPasswordSchema }),
  resetPassword
);
router.get('/me', authenticate, getMe);
router.patch(
  '/profile',
  authenticate,
  validateRequest({ body: updateProfileSchema }),
  updateProfile
);
router.post(
  '/change-password',
  authenticate,
  validateRequest({ body: changePasswordSchema }),
  changePassword
);

export default router;
