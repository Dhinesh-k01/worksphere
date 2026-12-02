import { Request, Response } from 'express';
import { env } from '../config/env.js';
import { authService } from '../services/auth.service.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { generateOpaqueToken } from '../utils/jwt.js';

const REFRESH_COOKIE_NAME = 'ws_refresh_token';
const CSRF_COOKIE_NAME = 'ws_csrf_token';
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

const setAuthCookies = (res: Response, refreshToken: string, csrfToken: string) => {
  const sameSite: 'none' | 'lax' = env.cookieSecure ? 'none' : 'lax';
  res.cookie(REFRESH_COOKIE_NAME, refreshToken, {
    httpOnly: true,
    sameSite,
    secure: env.cookieSecure,
    path: '/api/v1/auth',
    maxAge: SEVEN_DAYS_MS,
  });

  res.cookie(CSRF_COOKIE_NAME, csrfToken, {
    httpOnly: false,
    sameSite,
    secure: env.cookieSecure,
    path: '/',
    maxAge: SEVEN_DAYS_MS,
  });
};

const clearAuthCookies = (res: Response) => {
  const sameSite: 'none' | 'lax' = env.cookieSecure ? 'none' : 'lax';
  res.clearCookie(REFRESH_COOKIE_NAME, {
    path: '/api/v1/auth',
    sameSite,
    secure: env.cookieSecure,
  });
  res.clearCookie(CSRF_COOKIE_NAME, {
    path: '/',
    sameSite,
    secure: env.cookieSecure,
  });
};

const getRequestMeta = (req: Request) => ({
  ipAddress: req.ip,
  userAgent: req.get('user-agent'),
});

export const getCsrfToken = asyncHandler(async (_req: Request, res: Response) => {
  const csrfToken = generateOpaqueToken(24);
  const sameSite: 'none' | 'lax' = env.cookieSecure ? 'none' : 'lax';
  res.cookie(CSRF_COOKIE_NAME, csrfToken, {
    httpOnly: false,
    sameSite,
    secure: env.cookieSecure,
    path: '/',
    maxAge: SEVEN_DAYS_MS,
  });
  res.status(200).json(ApiResponse.success({ csrfToken }, 'CSRF token issued'));
});

export const register = asyncHandler(async (_req: Request, res: Response) => {
  res.status(403).json({
    success: false,
    message: 'Public registration is disabled. WorkSphere is invitation-only.',
  });
});

export const login = asyncHandler(async (req: Request, res: Response) => {
  const session = await authService.login(req.body, getRequestMeta(req));
  setAuthCookies(res, session.refreshToken, session.csrfToken);

  res.status(200).json(
    ApiResponse.success(
      {
        accessToken: session.accessToken,
        csrfToken: session.csrfToken,
        user: session.user,
      },
      'Login successful'
    )
  );
});

export const refresh = asyncHandler(async (req: Request, res: Response) => {
  const rawRefreshToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
  try {
    const session = await authService.refresh(rawRefreshToken, getRequestMeta(req));
    setAuthCookies(res, session.refreshToken, session.csrfToken);

    res.status(200).json(
      ApiResponse.success(
        {
          accessToken: session.accessToken,
          csrfToken: session.csrfToken,
          user: session.user,
        },
        'Token refreshed'
      )
    );
  } catch (error) {
    clearAuthCookies(res);
    throw error;
  }
});

export const logout = asyncHandler(async (req: Request, res: Response) => {
  const rawRefreshToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
  await authService.logout(rawRefreshToken, req.user?.userId, getRequestMeta(req));
  clearAuthCookies(res);

  res.status(200).json(ApiResponse.success(null, 'Logged out successfully'));
});

export const forgotPassword = asyncHandler(async (req: Request, res: Response) => {
  const result = await authService.forgotPassword(req.body.email, getRequestMeta(req));
  res.status(200).json(ApiResponse.success(result, result.message));
});

export const resetPassword = asyncHandler(async (req: Request, res: Response) => {
  await authService.resetPassword(
    req.body.token,
    req.body.password,
    getRequestMeta(req)
  );
  clearAuthCookies(res);
  res
    .status(200)
    .json(ApiResponse.success(null, 'Password has been reset successfully'));
});

export const getMe = asyncHandler(async (req: Request, res: Response) => {
  const user = await authService.getCurrentUser(req.user!.userId);
  res.status(200).json(ApiResponse.success(user, 'Current user fetched'));
});

export const updateProfile = asyncHandler(async (req: Request, res: Response) => {
  const user = await authService.updateProfile(
    req.user!.userId,
    req.body,
    getRequestMeta(req)
  );
  res.status(200).json(ApiResponse.success(user, 'Profile updated successfully'));
});

export const changePassword = asyncHandler(async (req: Request, res: Response) => {
  await authService.changePassword(
    req.user!.userId,
    req.user!.email,
    req.body,
    getRequestMeta(req)
  );
  res.status(200).json(ApiResponse.success(null, 'Password changed successfully'));
});
