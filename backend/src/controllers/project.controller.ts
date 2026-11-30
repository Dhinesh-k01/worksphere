import { Request, Response } from 'express';
import { projectService } from '../services/project.service.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { parsePaginationQuery } from '../utils/pagination.js';

const getMeta = (req: Request) => ({
  ipAddress: req.ip,
  userAgent: req.get('user-agent'),
});

export const listProjects = asyncHandler(async (req: Request, res: Response) => {
  const pagination = parsePaginationQuery(
    req.query as Record<string, unknown>,
    ['name', 'code', 'startDate', 'priority', 'status', 'progress', 'createdAt'],
    'createdAt'
  );
  const query = req.query as Record<string, string | undefined>;
  const result = await projectService.listProjects(req.user!, pagination, {
    status: query.status,
    priority: query.priority,
    managerId: query.managerId,
    startDateFrom: query.startDateFrom,
    startDateTo: query.startDateTo,
    endDateFrom: query.endDateFrom,
    endDateTo: query.endDateTo,
  });
  res.status(200).json(ApiResponse.paginated(result, 'Projects fetched'));
});

export const getProjectById = asyncHandler(async (req: Request, res: Response) => {
  const project = await projectService.getProjectById(req.user!, req.params.id as string);
  res.status(200).json(ApiResponse.success(project, 'Project details fetched'));
});

export const createProject = asyncHandler(async (req: Request, res: Response) => {
  const project = await projectService.createProject(
    req.body,
    req.user!.userId,
    getMeta(req)
  );
  res.status(201).json(ApiResponse.success(project, 'Project created successfully'));
});

export const updateProject = asyncHandler(async (req: Request, res: Response) => {
  const project = await projectService.updateProject(
    req.params.id as string,
    req.body,
    req.user!,
    getMeta(req)
  );
  res.status(200).json(ApiResponse.success(project, 'Project updated successfully'));
});

export const addProjectAttachment = asyncHandler(
  async (req: Request, res: Response) => {
    const project = await projectService.addAttachment(
      req.params.id as string,
      req.body,
      req.user!.userId,
      getMeta(req)
    );
    res.status(200).json(ApiResponse.success(project, 'Attachment added'));
  }
);

export const listEligibleProjectMembers = asyncHandler(async (req: Request, res: Response) => {
  const query = (res.locals.validatedQuery ?? {}) as { search?: string };
  const employees = await projectService.listEligibleMembers(
    req.params.id as string,
    req.user!,
    query.search
  );
  res.status(200).json(ApiResponse.success(employees, 'Eligible members fetched'));
});

export const addProjectMembers = asyncHandler(async (req: Request, res: Response) => {
  const project = await projectService.addMembers(
    req.params.id as string,
    req.body.employeeIds,
    req.user!,
    getMeta(req)
  );
  res.status(200).json(ApiResponse.success(project, 'Project members added'));
});

export const removeProjectMember = asyncHandler(async (req: Request, res: Response) => {
  const project = await projectService.removeMember(
    req.params.id as string,
    req.params.employeeId as string,
    req.user!,
    getMeta(req)
  );
  res.status(200).json(ApiResponse.success(project, 'Project member removed'));
});
