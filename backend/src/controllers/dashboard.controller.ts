import { Request, Response } from 'express';
import { dashboardService } from '../services/dashboard.service.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getDashboardOverview = asyncHandler(
  async (req: Request, res: Response) => {
    const data = await dashboardService.getDashboard(req.user!);
    res.status(200).json(ApiResponse.success(data, 'Dashboard data fetched'));
  }
);
