import { Request, Response } from 'express';
import { projectRepositoryService } from '../services/projectRepository.service.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { parsePaginationQuery } from '../utils/pagination.js';

const getMeta = (req: Request) => ({
  ipAddress: req.ip,
  userAgent: req.get('user-agent'),
});

export const listFolders = asyncHandler(async (req: Request, res: Response) => {
  const folders = await projectRepositoryService.listFolders(
    req.user!,
    req.query.projectId as string
  );
  res.status(200).json(ApiResponse.success(folders, 'Folders fetched'));
});

export const createFolder = asyncHandler(async (req: Request, res: Response) => {
  const folder = await projectRepositoryService.createFolder(req.body, req.user!, getMeta(req));
  res.status(201).json(ApiResponse.success(folder, 'Folder created'));
});

export const listDocuments = asyncHandler(async (req: Request, res: Response) => {
  const pagination = parsePaginationQuery(
    req.query as Record<string, unknown>,
    ['name', 'updatedAt', 'currentVersion'],
    'updatedAt'
  );
  const q = req.query as Record<string, string | undefined>;
  const result = await projectRepositoryService.listDocuments(req.user!, pagination, {
    projectId: q.projectId as string,
    folderId: q.folderId,
    mimeType: q.mimeType,
    includeArchived: q.includeArchived === 'true',
  });
  res.status(200).json(ApiResponse.paginated(result, 'Documents fetched'));
});

export const createDocument = asyncHandler(async (req: Request, res: Response) => {
  const doc = await projectRepositoryService.createDocument(req.body, req.user!, getMeta(req));
  res.status(201).json(ApiResponse.success(doc, 'Document uploaded'));
});

export const addDocumentVersion = asyncHandler(async (req: Request, res: Response) => {
  const doc = await projectRepositoryService.addDocumentVersion(
    req.params.id as string,
    req.body,
    req.user!,
    getMeta(req)
  );
  res.status(201).json(ApiResponse.success(doc, 'New document version uploaded'));
});

export const updateDocument = asyncHandler(async (req: Request, res: Response) => {
  const doc = await projectRepositoryService.updateDocument(
    req.params.id as string,
    req.body,
    req.user!,
    getMeta(req)
  );
  res.status(200).json(ApiResponse.success(doc, 'Document updated'));
});

export const getDocumentDownloadUrl = asyncHandler(async (req: Request, res: Response) => {
  const data = await projectRepositoryService.getDownloadUrl(req.params.id as string, req.user!);
  res.status(200).json(ApiResponse.success(data, 'Download URL generated'));
});
