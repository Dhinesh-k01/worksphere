import { apiClient } from '../services/api';
import { ApiEnvelope } from '../services/healthService';

export type UploadFolder = 'employees' | 'projects' | 'tasks' | 'chat' | 'profiles';

const readFileAsBase64 = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) {
        reject(new Error('Failed to read file'));
        return;
      }
      resolve(result);
    };
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });

/**
 * Uploads a file using S3 presigned URL if configured on the backend,
 * falling back seamlessly to local server storage (/storage/upload-local).
 */
export const uploadFileToStorage = async (
  file: File,
  folder: UploadFolder = 'profiles'
): Promise<{ fileUrl: string; key: string }> => {
  const mimeType = file.type || 'image/jpeg';

  try {
    const statusRes = await apiClient.get<ApiEnvelope<{ configured: boolean }>>('/storage/status');
    if (statusRes.data.data.configured) {
      const presign = await apiClient.post<
        ApiEnvelope<{ uploadUrl: string; fileUrl: string; key: string }>
      >('/storage/presign-upload', {
        fileName: file.name,
        mimeType,
        sizeBytes: file.size,
        folder,
      });
      const putRes = await fetch(presign.data.data.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': mimeType },
        body: file,
      });
      if (!putRes.ok) throw new Error('S3 upload failed');
      return {
        fileUrl: presign.data.data.fileUrl,
        key: presign.data.data.key,
      };
    }
  } catch {
    // Fall back to local upload endpoint
  }

  const dataBase64 = await readFileAsBase64(file);
  const localRes = await apiClient.post<
    ApiEnvelope<{ fileUrl: string; key: string; sizeBytes: number }>
  >('/storage/upload-local', {
    fileName: file.name,
    mimeType,
    dataBase64,
    folder,
  });

  return {
    fileUrl: localRes.data.data.fileUrl,
    key: localRes.data.data.key,
  };
};
