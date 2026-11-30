import { Router } from 'express';
import { getDashboardOverview } from '../controllers/dashboard.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';

const router = Router();

router.get('/', authenticate, getDashboardOverview);

export default router;
