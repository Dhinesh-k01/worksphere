import { Request, Response } from 'express';
import { roleService } from '../services/role.service.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { parsePaginationQuery } from '../utils/pagination.js';

const getMeta = (req: Request) => ({
  ipAddress: req.ip,
  userAgent: req.get('user-agent'),
});

export const listRoles = asyncHandler(async (_req: Request, res: Response) => {
  const roles = await roleService.listRoles();
  res.status(200).json(ApiResponse.success(roles, 'Roles fetched'));
});

export const getRoleById = asyncHandler(async (req: Request, res: Response) => {
  const role = await roleService.getRoleById(req.params.id as string);
  res.status(200).json(ApiResponse.success(role, 'Role fetched'));
});

export const createRole = asyncHandler(async (req: Request, res: Response) => {
  const role = await roleService.createRole(
    req.body,
    req.user!.userId,
    getMeta(req)
  );
  res.status(201).json(ApiResponse.success(role, 'Role created successfully'));
});

export const updateRole = asyncHandler(async (req: Request, res: Response) => {
  const role = await roleService.updateRole(
    req.params.id as string,
    req.body,
    req.user!.userId,
    getMeta(req)
  );
  res.status(200).json(ApiResponse.success(role, 'Role updated successfully'));
});

export const assignRolePermissions = asyncHandler(
  async (req: Request, res: Response) => {
    const role = await roleService.assignPermissions(
      req.params.id as string,
      req.body.permissionIds,
      req.body.menuKeys,
      req.user!.userId,
      getMeta(req)
    );
    res
      .status(200)
      .json(ApiResponse.success(role, 'Role permissions updated successfully'));
  }
);

export const listUsers = asyncHandler(async (req: Request, res: Response) => {
  const pagination = parsePaginationQuery(
    req.query as Record<string, unknown>,
    ['firstName', 'lastName', 'email', 'createdAt'],
    'createdAt'
  );
  const query = req.query as Record<string, string | undefined>;
  const result = await roleService.listUsers(pagination, {
    roleId: query.roleId,
    isActive:
      query.isActive === undefined ? undefined : query.isActive === 'true',
  });
  res.status(200).json(ApiResponse.paginated(result, 'Users fetched'));
});

export const assignUserRoles = asyncHandler(async (req: Request, res: Response) => {
  const updated = await roleService.assignRolesToUser(
    req.params.id as string,
    req.body.roleIds,
    req.user!.userId,
    getMeta(req)
  );
  res
    .status(200)
    .json(ApiResponse.success(updated, 'User roles updated successfully'));
});
