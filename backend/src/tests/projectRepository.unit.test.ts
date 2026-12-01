import request from 'supertest';
import app from '../app.js';
import { ALLOWED_UPLOAD_MIME_TYPES } from '../services/storage.service.js';
import {
  addDocumentVersionSchema,
  createDocumentSchema,
  createFolderSchema,
} from '../validators/projectRepository.validator.js';

describe('Project Repository (Unit)', () => {
  it('supports enterprise document MIME types including PDF, Office, Images, and ZIP', () => {
    expect(ALLOWED_UPLOAD_MIME_TYPES.has('application/pdf')).toBe(true);
    expect(
      ALLOWED_UPLOAD_MIME_TYPES.has(
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      )
    ).toBe(true);
    expect(
      ALLOWED_UPLOAD_MIME_TYPES.has(
        'application/vnd.openxmlformats-officedocument.presentationml.presentation'
      )
    ).toBe(true);
    expect(ALLOWED_UPLOAD_MIME_TYPES.has('application/zip')).toBe(true);
  });

  it('validates folder, document, and version schemas', () => {
    expect(
      createFolderSchema.safeParse({
        projectId: '507f1f77bcf86cd799439011',
        name: 'Architecture Specs',
      }).success
    ).toBe(true);

    expect(
      createDocumentSchema.safeParse({
        projectId: '507f1f77bcf86cd799439011',
        name: 'System Design v1.pdf',
        fileUrl: 'https://bucket.s3.amazonaws.com/projects/design.pdf',
        mimeType: 'application/pdf',
        clientVisible: false,
      }).success
    ).toBe(true);

    expect(
      addDocumentVersionSchema.safeParse({
        fileUrl: 'https://bucket.s3.amazonaws.com/projects/design-v2.pdf',
        mimeType: 'application/pdf',
        note: 'Updated ER diagram',
      }).success
    ).toBe(true);
  });

  it('blocks unauthenticated access to project repository endpoints', async () => {
    const pid = '507f1f77bcf86cd799439011';
    const [fRes, dRes] = await Promise.all([
      request(app).get(`/api/v1/project-repository/folders?projectId=${pid}`),
      request(app).get(`/api/v1/project-repository/documents?projectId=${pid}`),
    ]);
    expect(fRes.status).toBe(401);
    expect(dRes.status).toBe(401);
  });
});
