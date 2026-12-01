import { Request, Response } from 'express';
import { ClientStatus, ClientType } from '../models/Client.model.js';
import { clientService } from '../services/client.service.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { parsePaginationQuery } from '../utils/pagination.js';

const getMeta = (req: Request) => ({
  ipAddress: req.ip,
  userAgent: req.get('user-agent'),
});

const parseClientFilters = (query: Record<string, unknown>) => ({
  status: typeof query.status === 'string' ? (query.status as ClientStatus) : undefined,
  clientType: typeof query.clientType === 'string' ? (query.clientType as ClientType) : undefined,
  industry: typeof query.industry === 'string' ? query.industry : undefined,
  accountManagerId:
    typeof query.accountManagerId === 'string' ? query.accountManagerId : undefined,
  isActive:
    query.isActive === 'true' ? true : query.isActive === 'false' ? false : undefined,
});

export const listClients = asyncHandler(async (req: Request, res: Response) => {
  const pagination = parsePaginationQuery(
    req.query as Record<string, unknown>,
    ['companyName', 'clientId', 'status', 'clientType', 'createdAt'],
    'createdAt'
  );
  const filters = parseClientFilters(req.query as Record<string, unknown>);
  const result = await clientService.listClients(pagination, filters);
  res.status(200).json(ApiResponse.paginated(result, 'Clients fetched successfully'));
});

export const exportClients = asyncHandler(async (req: Request, res: Response) => {
  const pagination = parsePaginationQuery(
    req.query as Record<string, unknown>,
    ['companyName', 'clientId', 'status', 'clientType', 'createdAt'],
    'createdAt'
  );
  const filters = parseClientFilters(req.query as Record<string, unknown>);
  const csv = await clientService.exportClientsCsv(pagination, filters);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="clients-export.csv"');
  res.status(200).send(csv);
});

export const getClientById = asyncHandler(async (req: Request, res: Response) => {
  const client = await clientService.getClientById(req.params.id as string);
  res.status(200).json(ApiResponse.success(client, 'Client fetched successfully'));
});

export const createClient = asyncHandler(async (req: Request, res: Response) => {
  const client = await clientService.createClient(req.body, req.user!.userId, getMeta(req));
  res.status(201).json(ApiResponse.success(client, 'Client created successfully'));
});

export const updateClient = asyncHandler(async (req: Request, res: Response) => {
  const client = await clientService.updateClient(
    req.params.id as string,
    req.body,
    req.user!.userId,
    getMeta(req)
  );
  res.status(200).json(ApiResponse.success(client, 'Client updated successfully'));
});

export const updateClientStatus = asyncHandler(async (req: Request, res: Response) => {
  const client = await clientService.updateClientStatus(
    req.params.id as string,
    req.body.status,
    req.user!.userId,
    getMeta(req)
  );
  res.status(200).json(ApiResponse.success(client, 'Client status updated successfully'));
});

export const addClientNote = asyncHandler(async (req: Request, res: Response) => {
  const client = await clientService.addCommunicationNote(
    req.params.id as string,
    req.body,
    req.user!.userId,
    getMeta(req)
  );
  res.status(200).json(ApiResponse.success(client, 'Communication note added successfully'));
});

export const addClientDocument = asyncHandler(async (req: Request, res: Response) => {
  const client = await clientService.addDocument(
    req.params.id as string,
    req.body,
    req.user!.userId,
    getMeta(req)
  );
  res.status(200).json(ApiResponse.success(client, 'Client document added successfully'));
});

export const getClientProjects = asyncHandler(async (req: Request, res: Response) => {
  const projects = await clientService.getClientProjects(req.params.id as string);
  res.status(200).json(ApiResponse.success(projects, 'Client projects fetched successfully'));
});

export const getClientHistory = asyncHandler(async (req: Request, res: Response) => {
  const history = await clientService.getClientHistory(req.params.id as string);
  res.status(200).json(ApiResponse.success(history, 'Client history fetched successfully'));
});
