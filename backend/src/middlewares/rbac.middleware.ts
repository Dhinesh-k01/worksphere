import { NextFunction, Request, Response } from 'express';
import { ApiError } from '../utils/ApiError.js';

export const requirePermissions = (...requiredPermissions: string[]) => {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new ApiError(401, 'Authentication required'));
      return;
    }

    const userPermissions = new Set(req.user.permissions);
    const missing = requiredPermissions.filter((perm) => !userPermissions.has(perm));

    if (missing.length > 0) {
      next(
        new ApiError(403, 'Insufficient permissions to perform this action', {
          required: requiredPermissions,
          missing,
        })
      );
      return;
    }

    next();
  };
};

export const requireAnyPermission = (...allowedPermissions: string[]) => {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new ApiError(401, 'Authentication required'));
      return;
    }

    const userPermissions = new Set(req.user.permissions);
    const hasAny = allowedPermissions.some((perm) => userPermissions.has(perm));

    if (!hasAny) {
      next(
        new ApiError(403, 'Insufficient permissions to perform this action', {
          requiredAny: allowedPermissions,
        })
      );
      return;
    }

    next();
  };
};
