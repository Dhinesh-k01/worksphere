import { Request, Response } from 'express';
import { ProjectAssignmentStatus } from '../models/ProjectAssignment.model.js';
import { projectAssignmentService, UtilizationStatus } from '../services/projectAssignment.service.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { parsePaginationQuery } from '../utils/pagination.js';

const getMeta = (req: Request) => ({
  ipAddress: req.ip,
  userAgent: req.get('user-agent'),
});

export const listAssignments = asyncHandler(async (req: Request, res: Response) => {
  const pagination = parsePaginationQuery(
    req.query as Record<string, unknown>,
    ['startDate', 'expectedEndDate', 'allocationPercentage', 'status', 'createdAt'],
    'createdAt'
  );
  const query = req.query as Record<string, string | undefined>;
  const result = await projectAssignmentService.listAssignments(req.user!, pagination, {
    projectId: query.projectId,
    employeeId: query.employeeId,
    status: query.status as ProjectAssignmentStatus | undefined,
    upcomingDeadlineDays: query.upcomingDeadlineDays
      ? Number(query.upcomingDeadlineDays)
      : undefined,
  });
  res.status(200).json(ApiResponse.paginated(result, 'Project assignments fetched'));
});

export const getResourceCapacityOverview = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as Record<string, string | undefined>;
  const data = await projectAssignmentService.getResourceCapacityOverview(req.user!, {
    departmentId: query.departmentId,
    utilizationStatus: query.utilizationStatus as UtilizationStatus | undefined,
    search: query.search,
  });
  res.status(200).json(ApiResponse.success(data, 'Resource capacity overview fetched'));
});

export const getEmployeeCapacity = asyncHandler(async (req: Request, res: Response) => {
  const data = await projectAssignmentService.getEmployeeAllocationSummary(
    req.params.employeeId as string
  );
  res.status(200).json(ApiResponse.success(data, 'Employee allocation summary fetched'));
});

export const getAssignmentById = asyncHandler(async (req: Request, res: Response) => {
  const doc = await projectAssignmentService.getAssignmentById(req.params.id as string, req.user!);
  res.status(200).json(ApiResponse.success(doc, 'Assignment details fetched'));
});

export const createAssignment = asyncHandler(async (req: Request, res: Response) => {
  const result = await projectAssignmentService.createAssignment(req.body, req.user!, getMeta(req));
  res.status(201).json(ApiResponse.success(result, 'Project assignment created'));
});

export const updateAssignment = asyncHandler(async (req: Request, res: Response) => {
  const result = await projectAssignmentService.updateAssignment(
    req.params.id as string,
    req.body,
    req.user!,
    getMeta(req)
  );
  res.status(200).json(ApiResponse.success(result, 'Project assignment updated'));
});
