import { Request, Response } from 'express';
import { departmentService } from '../services/department.service.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { parsePaginationQuery } from '../utils/pagination.js';

const getMeta = (req: Request) => ({
  ipAddress: req.ip,
  userAgent: req.get('user-agent'),
});

export const listDepartments = asyncHandler(async (req: Request, res: Response) => {
  const pagination = parsePaginationQuery(
    req.query as Record<string, unknown>,
    ['name', 'code', 'createdAt'],
    'name'
  );
  const isActiveParam = req.query.isActive;
  const isActiveFilter =
    isActiveParam === 'true' ? true : isActiveParam === 'false' ? false : undefined;

  const result = await departmentService.listDepartments(pagination, isActiveFilter);
  res.status(200).json(ApiResponse.paginated(result, 'Departments fetched'));
});

export const getDepartmentById = asyncHandler(async (req: Request, res: Response) => {
  const dept = await departmentService.getDepartmentById(req.params.id as string);
  res.status(200).json(ApiResponse.success(dept, 'Department details fetched'));
});

export const createDepartment = asyncHandler(async (req: Request, res: Response) => {
  const dept = await departmentService.createDepartment(
    req.body,
    req.user!.userId,
    getMeta(req)
  );
  res.status(201).json(ApiResponse.success(dept, 'Department created successfully'));
});

export const updateDepartment = asyncHandler(async (req: Request, res: Response) => {
  const dept = await departmentService.updateDepartment(
    req.params.id as string,
    req.body,
    req.user!.userId,
    getMeta(req)
  );
  res.status(200).json(ApiResponse.success(dept, 'Department updated successfully'));
});
