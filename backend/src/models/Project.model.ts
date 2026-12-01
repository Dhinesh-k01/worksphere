import { Document, Schema, Types, model } from 'mongoose';

export type ProjectPriority = 'low' | 'medium' | 'high' | 'critical';
export type ProjectStatus = 'planning' | 'not_started' | 'active' | 'on_hold' | 'completed' | 'cancelled';

export interface IProjectAttachment {
  name: string;
  url: string;
  mimeType: string;
  sizeBytes?: number;
  uploadedBy: Types.ObjectId;
  uploadedAt: Date;
}

export interface IProject extends Document {
  name: string;
  code: string;
  description?: string;
  clientId?: Types.ObjectId | null;
  managerId: Types.ObjectId;
  /** Team Leader of the project (Employee). Optional. */
  teamLeaderId?: Types.ObjectId;
  memberIds: Types.ObjectId[];
  departmentId?: Types.ObjectId;
  startDate: Date;
  endDate?: Date;
  actualCompletionDate?: Date;
  budget?: number;
  estimatedHours?: number;
  technologyCategory?: string;
  repositoryUrl?: string;
  excludeCancelledInProgress: boolean;
  autoCompleteOn100: boolean;
  priority: ProjectPriority;
  status: ProjectStatus;
  progress: number;
  completedTaskCount: number;
  totalTaskCount: number;
  attachments: IProjectAttachment[];
  createdAt: Date;
  updatedAt: Date;
}

const projectAttachmentSchema = new Schema<IProjectAttachment>(
  {
    name: { type: String, required: true, trim: true },
    url: { type: String, required: true },
    mimeType: { type: String, required: true },
    sizeBytes: { type: Number },
    uploadedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    uploadedAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const projectSchema = new Schema<IProject>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    code: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },
    description: {
      type: String,
      default: '',
      trim: true,
    },
    clientId: {
      type: Schema.Types.ObjectId,
      ref: 'Client',
      default: null,
    },
    managerId: {
      type: Schema.Types.ObjectId,
      ref: 'Employee',
      required: true,
    },
    teamLeaderId: {
      type: Schema.Types.ObjectId,
      ref: 'Employee',
    },
    memberIds: [
      {
        type: Schema.Types.ObjectId,
        ref: 'Employee',
      },
    ],
    departmentId: {
      type: Schema.Types.ObjectId,
      ref: 'Department',
    },
    startDate: {
      type: Date,
      required: true,
    },
    endDate: {
      type: Date,
    },
    actualCompletionDate: {
      type: Date,
    },
    budget: {
      type: Number,
      min: 0,
    },
    estimatedHours: {
      type: Number,
      min: 0,
    },
    technologyCategory: {
      type: String,
      trim: true,
      default: '',
    },
    repositoryUrl: {
      type: String,
      trim: true,
      default: '',
    },
    excludeCancelledInProgress: {
      type: Boolean,
      default: true,
    },
    autoCompleteOn100: {
      type: Boolean,
      default: false,
    },
    priority: {
      type: String,
      enum: ['low', 'medium', 'high', 'critical'],
      default: 'medium',
    },
    status: {
      type: String,
      enum: ['planning', 'not_started', 'active', 'on_hold', 'completed', 'cancelled'],
      default: 'planning',
    },
    progress: {
      type: Number,
      min: 0,
      max: 100,
      default: 0,
    },
    completedTaskCount: {
      type: Number,
      min: 0,
      default: 0,
    },
    totalTaskCount: {
      type: Number,
      min: 0,
      default: 0,
    },
    attachments: {
      type: [projectAttachmentSchema],
      default: [],
      validate: {
        validator: (val: IProjectAttachment[]) => val.length <= 30,
        message: 'Project attachments cannot exceed 30 items.',
      },
    },
  },
  {
    timestamps: true,
    collection: 'projects',
  }
);

projectSchema.index({ managerId: 1, status: 1 });
projectSchema.index({ clientId: 1, status: 1 }, { sparse: true });
projectSchema.index({ memberIds: 1, status: 1 });
projectSchema.index({ teamLeaderId: 1 }, { sparse: true });
projectSchema.index({ status: 1, priority: 1 });
projectSchema.index({ departmentId: 1 }, { sparse: true });

export const Project = model<IProject>('Project', projectSchema);
