import { Document, Schema, Types, model } from 'mongoose';

export interface IProjectFolder extends Document {
  projectId: Types.ObjectId;
  name: string;
  parentFolderId?: Types.ObjectId | null;
  createdBy: Types.ObjectId;
  isArchived: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const projectFolderSchema = new Schema<IProjectFolder>(
  {
    projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    parentFolderId: { type: Schema.Types.ObjectId, ref: 'ProjectFolder', default: null },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    isArchived: { type: Boolean, default: false },
  },
  {
    timestamps: true,
    collection: 'project_folders',
  }
);

projectFolderSchema.index({ projectId: 1, parentFolderId: 1, isArchived: 1 });

export const ProjectFolder = model<IProjectFolder>('ProjectFolder', projectFolderSchema);
