import { Request, Response } from 'express';
import { DashboardRoleView, dashboardService } from '../services/dashboard.service.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { DashboardFilterQuery } from '../validators/dashboard.validator.js';

const handleDashboard = (forcedView?: DashboardRoleView) =>
  asyncHandler(async (req: Request, res: Response) => {
    const query = (res.locals.validatedQuery ?? req.query) as DashboardFilterQuery;
    const data = await dashboardService.getDashboard(req.user!, query, forcedView);
    res.status(200).json(ApiResponse.success(data, 'Dashboard data fetched'));
  });

export const getDashboardOverview = handleDashboard();
export const getDirectorDashboard = handleDashboard('director');
export const getHrDashboard = handleDashboard('hr');
export const getProjectManagerDashboard = handleDashboard('project_manager');
export const getTeamLeaderDashboard = handleDashboard('team_leader');
export const getEmployeeDashboard = handleDashboard('employee');
