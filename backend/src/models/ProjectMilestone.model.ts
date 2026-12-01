import { Document, Schema, Types, model } from 'mongoose';

export type MilestoneStatus = 'pending' | 'in_progress' | 'completed' | 'delayed';

export interface IProjectMilestone extends Document {
  projectId: Types.ObjectId;
  title: string;
  description?: string;
  dueDate: Date;
  completedAt?: Date;
  status: MilestoneStatus;
  order: number;
  clientVisible: boolean;
  createdBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const projectMilestoneSchema = new Schema<IProjectMilestone>(
  {
    projectId: {
      type: Schema.Types.ObjectId,
      ref: 'Project',
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      trim: true,
      default: '',
    },
    dueDate: {
      type: Date,
      required: true,
    },
    completedAt: {
      type: Date,
    },
    status: {
      type: String,
      enum: ['pending', 'in_progress', 'completed', 'delayed'],
      default: 'pending',
    },
    order: {
      type: Number,
      min: 0,
      default: 0,
    },
    clientVisible: {
      type: Boolean,
      default: true,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  {
    timestamps: true,
    collection: 'project_milestones',
  }
);

projectMilestoneSchema.index({ projectId: 1, order: 1, dueDate: 1 });
projectMilestoneSchema.index({ projectId: 1, status: 1 });

export const ProjectMilestone = model<IProjectMilestone>(
  'ProjectMilestone',
  projectMilestoneSchema
);
