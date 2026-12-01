import { Types } from 'mongoose';
import { Project, ProjectDocument, ProjectFolder } from '../models/index.js';
import { auditLogRepository } from '../repositories/auditLog.repository.js';
import { AuthenticatedUser } from '../types/auth.types.js';
import { PaginationOptions } from '../types/pagination.types.js';
import { ApiError } from '../utils/ApiError.js';
import { escapeRegex } from '../utils/regex.js';
import { accessService } from './access.service.js';
import { RequestMeta } from './auth.service.js';
import { eventsRecorderService } from './eventsRecorder.service.js';
import { isStorageConfigured, storageService } from './storage.service.js';

const POPULATE_DOC = [
  { path: 'folderId', select: 'name' },
  { path: 'ownerUserId', select: 'firstName lastName email' },
  { path: 'versions.uploadedBy', select: 'firstName lastName email' },
];

export class ProjectRepositoryService {
  private async verifyProjectAccess(actor: AuthenticatedUser, projectId: string) {
    const project = await Project.findById(projectId).lean();
    if (!project || !(await accessService.canAccessProject(actor, project as never))) {
      throw new ApiError(404, 'Project not found or access denied');
    }
    return project;
  }

  async listFolders(actor: AuthenticatedUser, projectId: string) {
    await this.verifyProjectAccess(actor, projectId);
    return ProjectFolder.find({
      projectId: new Types.ObjectId(projectId),
      isArchived: false,
    })
      .sort({ name: 1 })
      .lean()
      .exec();
  }

  async createFolder(
    input: { projectId: string; name: string; parentFolderId?: string | null },
    actor: AuthenticatedUser,
    meta: RequestMeta
  ) {
    await this.verifyProjectAccess(actor, input.projectId);
    const created = await ProjectFolder.create({
      projectId: new Types.ObjectId(input.projectId),
      name: input.name.trim(),
      parentFolderId: input.parentFolderId ? new Types.ObjectId(input.parentFolderId) : null,
      createdBy: new Types.ObjectId(actor.userId),
    });

    await auditLogRepository.create({
      actorUserId: actor.userId as unknown as never,
      action: 'document.folder_create',
      entityType: 'ProjectFolder',
      entityId: created._id as never,
      metadata: { projectId: input.projectId, name: created.name },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return created.toObject();
  }

  async listDocuments(
    actor: AuthenticatedUser,
    pagination: PaginationOptions,
    filters: {
      projectId: string;
      folderId?: string;
      mimeType?: string;
      includeArchived?: boolean;
    }
  ) {
    await this.verifyProjectAccess(actor, filters.projectId);

    const query: Record<string, unknown> = {
      projectId: new Types.ObjectId(filters.projectId),
    };
    if (!filters.includeArchived) query.isArchived = false;
    if (filters.folderId) query.folderId = new Types.ObjectId(filters.folderId);
    if (filters.mimeType) query.mimeType = { $regex: escapeRegex(filters.mimeType), $options: 'i' };

    if (pagination.search) {
      const rx = escapeRegex(pagination.search);
      query.$or = [
        { name: { $regex: rx, $options: 'i' } },
        { description: { $regex: rx, $options: 'i' } },
      ];
    }

    const skip = (pagination.page - 1) * pagination.limit;
    const [items, totalItems] = await Promise.all([
      ProjectDocument.find(query)
        .populate(POPULATE_DOC)
        .sort({ updatedAt: -1 })
        .skip(skip)
        .limit(pagination.limit)
        .lean(),
      ProjectDocument.countDocuments(query),
    ]);

    const totalPages = Math.max(1, Math.ceil(totalItems / pagination.limit));
    return {
      items,
      meta: {
        page: pagination.page,
        limit: pagination.limit,
        totalItems,
        totalPages,
        hasNextPage: pagination.page < totalPages,
        hasPrevPage: pagination.page > 1,
      },
    };
  }

  async createDocument(
    input: {
      projectId: string;
      folderId?: string | null;
      name: string;
      description?: string;
      fileUrl: string;
      s3Key?: string;
      mimeType: string;
      sizeBytes?: number;
      clientVisible?: boolean;
    },
    actor: AuthenticatedUser,
    meta: RequestMeta
  ) {
    await this.verifyProjectAccess(actor, input.projectId);

    const now = new Date();
    const created = await ProjectDocument.create({
      projectId: new Types.ObjectId(input.projectId),
      folderId: input.folderId ? new Types.ObjectId(input.folderId) : null,
      name: input.name.trim(),
      description: input.description?.trim() ?? '',
      fileUrl: input.fileUrl.trim(),
      s3Key: input.s3Key?.trim(),
      mimeType: input.mimeType.trim(),
      sizeBytes: input.sizeBytes,
      currentVersion: 1,
      versions: [
        {
          version: 1,
          fileUrl: input.fileUrl.trim(),
          s3Key: input.s3Key?.trim(),
          mimeType: input.mimeType.trim(),
          sizeBytes: input.sizeBytes,
          note: 'Initial upload',
          uploadedBy: new Types.ObjectId(actor.userId),
          uploadedAt: now,
        },
      ],
      clientVisible: input.clientVisible ?? false,
      ownerUserId: new Types.ObjectId(actor.userId),
    });

    await Promise.all([
      auditLogRepository.create({
        actorUserId: actor.userId as unknown as never,
        action: 'document.upload',
        entityType: 'ProjectDocument',
        entityId: created._id as never,
        metadata: { projectId: input.projectId, name: created.name, version: 1 },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      }),
      eventsRecorderService.recordEvent({
        eventType: 'document_uploaded',
        actorUserId: actor.userId,
        relatedProjectId: input.projectId,
        entityType: 'ProjectDocument',
        entityId: String(created._id),
        description: `Uploaded document "${created.name}" (v1)`,
      }),
    ]);

    return ProjectDocument.findById(created._id).populate(POPULATE_DOC).lean();
  }

  async addDocumentVersion(
    id: string,
    input: {
      fileUrl: string;
      s3Key?: string;
      mimeType: string;
      sizeBytes?: number;
      note?: string;
    },
    actor: AuthenticatedUser,
    meta: RequestMeta
  ) {
    const doc = await ProjectDocument.findById(id);
    if (!doc) throw new ApiError(404, 'Document not found');
    await this.verifyProjectAccess(actor, String(doc.projectId));

    const nextVersion = (doc.currentVersion || 1) + 1;
    doc.currentVersion = nextVersion;
    doc.fileUrl = input.fileUrl.trim();
    if (input.s3Key !== undefined) doc.s3Key = input.s3Key.trim();
    doc.mimeType = input.mimeType.trim();
    if (input.sizeBytes !== undefined) doc.sizeBytes = input.sizeBytes;
    doc.versions.unshift({
      version: nextVersion,
      fileUrl: input.fileUrl.trim(),
      s3Key: input.s3Key?.trim(),
      mimeType: input.mimeType.trim(),
      sizeBytes: input.sizeBytes,
      note: input.note?.trim() ?? '',
      uploadedBy: new Types.ObjectId(actor.userId),
      uploadedAt: new Date(),
    });
    await doc.save();

    await auditLogRepository.create({
      actorUserId: actor.userId as unknown as never,
      action: 'document.version_upload',
      entityType: 'ProjectDocument',
      entityId: id as unknown as never,
      metadata: { name: doc.name, version: nextVersion },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return ProjectDocument.findById(id).populate(POPULATE_DOC).lean();
  }

  async updateDocument(
    id: string,
    input: {
      name?: string;
      description?: string;
      folderId?: string | null;
      clientVisible?: boolean;
      isArchived?: boolean;
    },
    actor: AuthenticatedUser,
    meta: RequestMeta
  ) {
    const doc = await ProjectDocument.findById(id);
    if (!doc) throw new ApiError(404, 'Document not found');
    await this.verifyProjectAccess(actor, String(doc.projectId));

    const prevClientVisible = doc.clientVisible;
    if (input.name !== undefined) doc.name = input.name.trim();
    if (input.description !== undefined) doc.description = input.description.trim();
    if (input.folderId !== undefined) {
      doc.folderId = input.folderId ? new Types.ObjectId(input.folderId) : null;
    }
    if (input.clientVisible !== undefined) doc.clientVisible = input.clientVisible;
    if (input.isArchived !== undefined) doc.isArchived = input.isArchived;

    await doc.save();

    await auditLogRepository.create({
      actorUserId: actor.userId as unknown as never,
      action:
        input.clientVisible !== undefined && input.clientVisible !== prevClientVisible
          ? 'document.permission_update'
          : 'document.update',
      entityType: 'ProjectDocument',
      entityId: id as unknown as never,
      metadata: { name: doc.name, clientVisible: doc.clientVisible, isArchived: doc.isArchived },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return ProjectDocument.findById(id).populate(POPULATE_DOC).lean();
  }

  async getDownloadUrl(id: string, actor: AuthenticatedUser) {
    const doc = await ProjectDocument.findById(id).lean();
    if (!doc) throw new ApiError(404, 'Document not found');
    await this.verifyProjectAccess(actor, String(doc.projectId));

    if (doc.s3Key && isStorageConfigured()) {
      const signedUrl = await storageService.createPresignedDownloadUrl(doc.s3Key);
      return { url: signedUrl, name: doc.name, mimeType: doc.mimeType };
    }
    return { url: doc.fileUrl, name: doc.name, mimeType: doc.mimeType };
  }
}

export const projectRepositoryService = new ProjectRepositoryService();
