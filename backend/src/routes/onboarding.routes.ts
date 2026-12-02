import { Router } from 'express';
import {
  getOnboarding,
  replayOnboardingTour,
  updateOnboarding,
} from '../controllers/onboarding.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { validateRequest } from '../middlewares/validate.middleware.js';
import { updateOnboardingSchema } from '../validators/onboarding.validator.js';

const router = Router();

router.use(authenticate);

router.get('/', getOnboarding);
router.patch('/', validateRequest({ body: updateOnboardingSchema }), updateOnboarding);
router.post('/replay', replayOnboardingTour);

export default router;
