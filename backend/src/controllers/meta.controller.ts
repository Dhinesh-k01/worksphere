import { Request, Response } from 'express';
import { MENU_CATEGORIES, MENU_ITEMS } from '../config/menuRegistry.js';
import { metaService } from '../services/meta.service.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { parsePaginationQuery } from '../utils/pagination.js';

export const getEnums = asyncHandler(async (_req: Request, res: Response) => {
  const enums = metaService.getSystemEnums();
  res.status(200).json(ApiResponse.success(enums, 'System enums fetched'));
});

export const getLeaveTypes = asyncHandler(async (_req: Request, res: Response) => {
  const leaveTypes = await metaService.getActiveLeaveTypes();
  res
    .status(200)
    .json(ApiResponse.success(leaveTypes, 'Active leave types fetched'));
});

export const getRoles = asyncHandler(async (_req: Request, res: Response) => {
  const roles = await metaService.getActiveRoles();
  res.status(200).json(ApiResponse.success(roles, 'Active roles fetched'));
});

export const getPermissions = asyncHandler(async (req: Request, res: Response) => {
  const pagination = parsePaginationQuery(
    req.query as Record<string, unknown>,
    ['key', 'module', 'createdAt'],
    'key'
  );
  const moduleFilter =
    typeof req.query.module === 'string' && req.query.module.trim()
      ? req.query.module.trim()
      : undefined;

  const result = await metaService.getPermissions(pagination, moduleFilter);
  res
    .status(200)
    .json(ApiResponse.paginated(result, 'Permissions fetched successfully'));
});

export const getMenuRegistry = asyncHandler(async (_req: Request, res: Response) => {
  res.status(200).json(
    ApiResponse.success(
      {
        categories: [...MENU_CATEGORIES].sort((a, b) => a.order - b.order),
        items: MENU_ITEMS.filter((i) => i.active).sort((a, b) => a.order - b.order),
      },
      'Menu registry fetched'
    )
  );
});
