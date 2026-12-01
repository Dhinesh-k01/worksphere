import { Request, Response } from 'express';
import { clientPortalService } from '../services/clientPortal.service.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getPortalOverview = asyncHandler(async (req: Request, res: Response) => {
  const clientId = typeof req.query.clientId === 'string' ? req.query.clientId : undefined;
  const overview = await clientPortalService.getOverview(req.user!, clientId);
  res.status(200).json(ApiResponse.success(overview, 'Client portal overview retrieved'));
});

export const listPortalDocuments = asyncHandler(async (req: Request, res: Response) => {
  const result = await clientPortalService.listDocuments(req.user!, req.query);
  res.status(200).json(ApiResponse.paginated(result, 'Client shared documents retrieved'));
});

export const downloadPortalDocument = asyncHandler(async (req: Request, res: Response) => {
  const clientId = typeof req.query.clientId === 'string' ? req.query.clientId : undefined;
  const result = await clientPortalService.getDocumentDownloadUrl(
    req.user!,
    String(req.params.id),
    clientId
  );
  res.status(200).json(ApiResponse.success(result, 'Download URL generated'));
});

export const listPortalTickets = asyncHandler(async (req: Request, res: Response) => {
  const result = await clientPortalService.listTickets(req.user!, req.query);
  res.status(200).json(ApiResponse.paginated(result, 'Client tickets retrieved'));
});

export const createPortalTicket = asyncHandler(async (req: Request, res: Response) => {
  const created = await clientPortalService.createTicket(req.user!, req.body);
  res.status(201).json(ApiResponse.success(created, 'Support ticket created'));
});

export const addPortalTicketComment = asyncHandler(async (req: Request, res: Response) => {
  const updated = await clientPortalService.addTicketComment(
    req.user!,
    String(req.params.id),
    req.body.body,
    req.body.clientId
  );
  res.status(200).json(ApiResponse.success(updated, 'Comment added'));
});

export const provisionPortalUser = asyncHandler(async (req: Request, res: Response) => {
  const provisioned = await clientPortalService.provisionClientUser(req.user!, req.body);
  res.status(201).json(ApiResponse.success(provisioned, 'Client portal user provisioned'));
});
