import { Request, Response } from 'express';
import { reportService } from '../services/report.service.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getAnalyticsOverview = asyncHandler(
  async (req: Request, res: Response) => {
    const query = (res.locals.validatedQuery ?? req.query) as {
      year?: number;
      month?: number;
      startDate?: string;
      endDate?: string;
    };
    const data = await reportService.getAnalyticsOverview(query);
    res.status(200).json(ApiResponse.success(data, 'Analytics report generated'));
  }
);

export const getEnterpriseAnalytics = asyncHandler(
  async (req: Request, res: Response) => {
    const query = (res.locals.validatedQuery ?? req.query) as {
      year?: number;
      month?: number;
      startDate?: string;
      endDate?: string;
    };
    const data = await reportService.getEnterpriseAnalytics(query);
    res.status(200).json(ApiResponse.success(data, 'Enterprise analytics generated'));
  }
);

export const exportReportCsv = asyncHandler(async (req: Request, res: Response) => {
  const query = (res.locals.validatedQuery ?? req.query) as {
    type:
      | 'employees'
      | 'attendance'
      | 'leave'
      | 'projects'
      | 'tasks'
      | 'departments'
      | 'time_entries'
      | 'tickets'
      | 'reimbursements';
    year?: number;
    month?: number;
    startDate?: string;
    endDate?: string;
  };
  const { filename, csv } = await reportService.exportCsv(query.type, query);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.status(200).send(csv);
});
