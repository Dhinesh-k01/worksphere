import { apiClient } from './api';
import { ApiEnvelope } from './healthService';
import { PaginationMeta } from './roleService';

export interface ProjectFolderItem {
  _id: string;
  projectId: string;
  name: string;
  parentFolderId?: string | null;
  isArchived: boolean;
  createdAt: string;
}

export interface DocumentVersionItem {
  _id?: string;
  version: number;
  fileUrl: string;
  s3Key?: string;
  mimeType: string;
  sizeBytes?: number;
  note?: string;
  uploadedBy?: { firstName: string; lastName: string; email: string };
  uploadedAt: string;
}

export interface ProjectDocumentItem {
  _id: string;
  projectId: string;
  folderId?: { _id: string; name: string } | null;
  name: string;
  description?: string;
  fileUrl: string;
  s3Key?: string;
  mimeType: string;
  sizeBytes?: number;
  currentVersion: number;
  versions: DocumentVersionItem[];
  clientVisible: boolean;
  isArchived: boolean;
  ownerUserId?: { firstName: string; lastName: string; email: string };
  createdAt: string;
  updatedAt: string;
}

export const projectRepositoryService = {
  async listFolders(projectId: string): Promise<ProjectFolderItem[]> {
    const res = await apiClient.get<ApiEnvelope<ProjectFolderItem[]>>(
      '/project-repository/folders',
      { params: { projectId } }
    );
    return res.data.data;
  },

  async createFolder(payload: {
    projectId: string;
    name: string;
    parentFolderId?: string | null;
  }): Promise<ProjectFolderItem> {
    const res = await apiClient.post<ApiEnvelope<ProjectFolderItem>>(
      '/project-repository/folders',
      payload
    );
    return res.data.data;
  },

  async listDocuments(params: {
    projectId: string;
    folderId?: string;
    mimeType?: string;
    includeArchived?: 'true' | 'false';
    search?: string;
    page?: number;
    limit?: number;
  }): Promise<{ items: ProjectDocumentItem[]; meta: PaginationMeta }> {
    const res = await apiClient.get<
      ApiEnvelope<ProjectDocumentItem[]> & { meta: PaginationMeta }
    >('/project-repository/documents', { params });
    return { items: res.data.data, meta: res.data.meta };
  },

  async createDocument(payload: {
    projectId: string;
    folderId?: string | null;
    name: string;
    description?: string;
    fileUrl: string;
    s3Key?: string;
    mimeType: string;
    sizeBytes?: number;
    clientVisible?: boolean;
  }): Promise<ProjectDocumentItem> {
    const res = await apiClient.post<ApiEnvelope<ProjectDocumentItem>>(
      '/project-repository/documents',
      payload
    );
    return res.data.data;
  },

  async addVersion(
    id: string,
    payload: {
      fileUrl: string;
      s3Key?: string;
      mimeType: string;
      sizeBytes?: number;
      note?: string;
    }
  ): Promise<ProjectDocumentItem> {
    const res = await apiClient.post<ApiEnvelope<ProjectDocumentItem>>(
      `/project-repository/documents/${id}/versions`,
      payload
    );
    return res.data.data;
  },

  async updateDocument(
    id: string,
    payload: {
      name?: string;
      description?: string;
      folderId?: string | null;
      clientVisible?: boolean;
      isArchived?: boolean;
    }
  ): Promise<ProjectDocumentItem> {
    const res = await apiClient.patch<ApiEnvelope<ProjectDocumentItem>>(
      `/project-repository/documents/${id}`,
      payload
    );
    return res.data.data;
  },

  async getDownloadUrl(id: string): Promise<{ url: string; name: string; mimeType: string }> {
    const res = await apiClient.get<
      ApiEnvelope<{ url: string; name: string; mimeType: string }>
    >(`/project-repository/documents/${id}/download`);
    return res.data.data;
  },

  async presignS3Upload(payload: {
    fileName: string;
    mimeType: string;
    sizeBytes: number;
  }): Promise<{ uploadUrl: string; fileUrl: string; key: string }> {
    const res = await apiClient.post<
      ApiEnvelope<{ uploadUrl: string; fileUrl: string; key: string }>
    >('/storage/presign-upload', { ...payload, folder: 'projects' });
    return res.data.data;
  },
};
