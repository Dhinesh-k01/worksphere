import { Router } from 'express';
import { PERMISSIONS } from '../config/permissions.js';
import {
  getDashboardOverview,
  getDirectorDashboard,
  getEmployeeDashboard,
  getHrDashboard,
  getProjectManagerDashboard,
  getTeamLeaderDashboard,
} from '../controllers/dashboard.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { requireAnyPermission, requirePermissions } from '../middlewares/rbac.middleware.js';
import { validateRequest } from '../middlewares/validate.middleware.js';
import { dashboardFilterQuerySchema } from '../validators/dashboard.validator.js';

const router = Router();

router.use(authenticate);

router.get(
  '/',
  requireAnyPermission(
    PERMISSIONS.DASHBOARD_MANAGEMENT_VIEW,
    PERMISSIONS.DASHBOARD_HR_VIEW,
    PERMISSIONS.DASHBOARD_PROJECT_MANAGER_VIEW,
    PERMISSIONS.DASHBOARD_TEAM_LEADER_VIEW,
    PERMISSIONS.DASHBOARD_EMPLOYEE_VIEW
  ),
  validateRequest({ query: dashboardFilterQuerySchema }),
  getDashboardOverview
);

router.get(
  '/management',
  requirePermissions(PERMISSIONS.DASHBOARD_MANAGEMENT_VIEW),
  validateRequest({ query: dashboardFilterQuerySchema }),
  getDirectorDashboard
);

router.get(
  '/director',
  requirePermissions(PERMISSIONS.DASHBOARD_MANAGEMENT_VIEW),
  validateRequest({ query: dashboardFilterQuerySchema }),
  getDirectorDashboard
);

router.get(
  '/hr',
  requirePermissions(PERMISSIONS.DASHBOARD_HR_VIEW),
  validateRequest({ query: dashboardFilterQuerySchema }),
  getHrDashboard
);

router.get(
  '/project-manager',
  requirePermissions(PERMISSIONS.DASHBOARD_PROJECT_MANAGER_VIEW),
  validateRequest({ query: dashboardFilterQuerySchema }),
  getProjectManagerDashboard
);

router.get(
  '/team-leader',
  requirePermissions(PERMISSIONS.DASHBOARD_TEAM_LEADER_VIEW),
  validateRequest({ query: dashboardFilterQuerySchema }),
  getTeamLeaderDashboard
);

router.get(
  '/employee',
  requirePermissions(PERMISSIONS.DASHBOARD_EMPLOYEE_VIEW),
  validateRequest({ query: dashboardFilterQuerySchema }),
  getEmployeeDashboard
);

export default router;
