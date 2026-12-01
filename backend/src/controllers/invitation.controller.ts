import { Request, Response } from 'express';
import { invitationService } from '../services/invitation.service.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const getMeta = (req: Request) => ({
  ipAddress: req.ip,
  userAgent: req.get('user-agent'),
});

export const createEmployeeInvitation = asyncHandler(async (req: Request, res: Response) => {
  const result = await invitationService.createEmployeeInvite(req.body, req.user!, getMeta(req));
  res.status(201).json(ApiResponse.success(result, 'Employee invitation sent'));
});

export const createClientInvitation = asyncHandler(async (req: Request, res: Response) => {
  const result = await invitationService.createClientInvite(req.body, req.user!, getMeta(req));
  res.status(201).json(ApiResponse.success(result, 'Client Portal invitation sent'));
});

export const resendInvitation = asyncHandler(async (req: Request, res: Response) => {
  const result = await invitationService.resendInvite(
    String(req.params.userId),
    req.body?.expiryHours,
    req.user!,
    getMeta(req)
  );
  res.status(200).json(ApiResponse.success(result, 'Invitation resent'));
});

export const revokeInvitation = asyncHandler(async (req: Request, res: Response) => {
  const result = await invitationService.revokeInvite(
    String(req.params.userId),
    req.user!,
    req.body?.reason,
    getMeta(req)
  );
  res.status(200).json(ApiResponse.success(result, 'Invitation revoked'));
});

export const validateInvitationToken = asyncHandler(async (req: Request, res: Response) => {
  const token = String(req.query.token || '');
  const result = await invitationService.validateInviteToken(token);
  res.status(200).json(ApiResponse.success(result, 'Invitation token is valid'));
});

export const acceptInvitation = asyncHandler(async (req: Request, res: Response) => {
  const result = await invitationService.acceptInvitation(
    req.body.token,
    req.body.password,
    getMeta(req)
  );
  res.status(200).json(ApiResponse.success(result, 'Account activated successfully'));
});
