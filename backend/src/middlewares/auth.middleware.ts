import { NextFunction, Request, Response } from 'express';
import { userRepository } from '../repositories/user.repository.js';
import { AuthenticatedUser } from '../types/auth.types.js';
import { ApiError } from '../utils/ApiError.js';
import { verifyAccessToken } from '../utils/jwt.js';

interface PopulatedRole {
  slug: string;
  menuKeys?: string[];
  permissions?: Array<{ key: string }>;
}

export const extractUserContext = (userDoc: {
  _id: unknown;
  email: string;
  firstName: string;
  lastName: string;
  employeeId?: unknown;
  clientId?: unknown;
  profilePhotoUrl?: string;
  status?: string;
  roles?: unknown[];
  mustChangePassword?: boolean;
}): AuthenticatedUser => {
  const roles = (userDoc.roles ?? []) as PopulatedRole[];
  const roleSlugs = roles.map((r) => r.slug).filter(Boolean);
  const permissionSet = new Set<string>();
  const menuKeySet = new Set<string>();

  for (const role of roles) {
    for (const perm of role.permissions ?? []) {
      if (perm?.key) permissionSet.add(perm.key);
    }
    for (const menuKey of role.menuKeys ?? []) {
      if (menuKey) menuKeySet.add(menuKey);
    }
  }

  return {
    userId: String(userDoc._id),
    email: userDoc.email,
    firstName: userDoc.firstName,
    lastName: userDoc.lastName,
    roles: roleSlugs,
    permissions: Array.from(permissionSet),
    menuKeys: Array.from(menuKeySet),
    employeeId: userDoc.employeeId ? String(userDoc.employeeId) : undefined,
    clientId: userDoc.clientId ? String(userDoc.clientId) : undefined,
    profilePhotoUrl: userDoc.profilePhotoUrl || undefined,
    mustChangePassword: Boolean(userDoc.mustChangePassword),
  };
};

export const authenticate = async (
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      next(new ApiError(401, 'Authentication required'));
      return;
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      next(new ApiError(401, 'Authentication token missing'));
      return;
    }

    const payload = verifyAccessToken(token);
    const userDoc = await userRepository.findByIdWithRoles(payload.sub);

    const effectiveStatus = userDoc?.status ?? (userDoc?.isActive ? 'active' : 'disabled');
    if (!userDoc || !userDoc.isActive || effectiveStatus !== 'active') {
      next(new ApiError(401, 'User account is inactive or no longer exists'));
      return;
    }

    req.user = extractUserContext(userDoc);
    next();
  } catch {
    next(new ApiError(401, 'Invalid or expired access token'));
  }
};

export const verifyCsrf = (
  req: Request,
  _res: Response,
  next: NextFunction
): void => {
  const csrfCookie = req.cookies?.ws_csrf_token as string | undefined;
  const csrfHeader = req.headers['x-csrf-token'] as string | undefined;

  if (!csrfCookie || !csrfHeader || csrfCookie !== csrfHeader) {
    next(new ApiError(403, 'Invalid or missing CSRF token'));
    return;
  }

  next();
};
