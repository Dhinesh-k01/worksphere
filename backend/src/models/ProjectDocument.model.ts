import { Document, Schema, Types, model } from 'mongoose';

export interface IDocumentVersion {
  _id?: Types.ObjectId;
  version: number;
  fileUrl: string;
  s3Key?: string;
  mimeType: string;
  sizeBytes?: number;
  note?: string;
  uploadedBy: Types.ObjectId;
  uploadedAt: Date;
}

export interface IProjectDocument extends Document {
  projectId: Types.ObjectId;
  folderId?: Types.ObjectId | null;
  name: string;
  description?: string;
  fileUrl: string;
  s3Key?: string;
  mimeType: string;
  sizeBytes?: number;
  currentVersion: number;
  versions: IDocumentVersion[];
  clientVisible: boolean;
  isArchived: boolean;
  ownerUserId: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const documentVersionSchema = new Schema<IDocumentVersion>(
  {
    version: { type: Number, required: true, min: 1 },
    fileUrl: { type: String, required: true, trim: true },
    s3Key: { type: String, trim: true },
    mimeType: { type: String, required: true, trim: true },
    sizeBytes: { type: Number, min: 0 },
    note: { type: String, trim: true, default: '' },
    uploadedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    uploadedAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const projectDocumentSchema = new Schema<IProjectDocument>(
  {
    projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true },
    folderId: { type: Schema.Types.ObjectId, ref: 'ProjectFolder', default: null },
    name: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, trim: true, default: '', maxlength: 1000 },
    fileUrl: { type: String, required: true, trim: true },
    s3Key: { type: String, trim: true },
    mimeType: { type: String, required: true, trim: true },
    sizeBytes: { type: Number, min: 0 },
    currentVersion: { type: Number, min: 1, default: 1 },
    versions: { type: [documentVersionSchema], default: [] },
    clientVisible: { type: Boolean, default: false },
    isArchived: { type: Boolean, default: false },
    ownerUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  {
    timestamps: true,
    collection: 'project_documents',
  }
);

projectDocumentSchema.index({ projectId: 1, folderId: 1, isArchived: 1 });
projectDocumentSchema.index({ projectId: 1, clientVisible: 1, isArchived: 1 });
projectDocumentSchema.index({ mimeType: 1 });

export const ProjectDocument = model<IProjectDocument>(
  'ProjectDocument',
  projectDocumentSchema
);
