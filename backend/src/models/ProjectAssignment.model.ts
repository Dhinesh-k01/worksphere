import { Document, Schema, Types, model } from 'mongoose';

export type ProjectAssignmentStatus = 'planned' | 'active' | 'paused' | 'completed' | 'cancelled';

export interface IProjectAssignmentHistoryEntry {
  _id?: Types.ObjectId;
  action: 'created' | 'updated' | 'status_changed' | 'ended';
  previousAllocation?: number;
  newAllocation?: number;
  previousStatus?: string;
  newStatus?: string;
  note?: string;
  changedBy: Types.ObjectId;
  changedAt: Date;
}

export interface IProjectAssignment extends Document {
  projectId: Types.ObjectId;
  employeeId: Types.ObjectId;
  assignedRole: string;
  startDate: Date;
  expectedEndDate?: Date;
  actualEndDate?: Date;
  allocationPercentage: number;
  estimatedWorkingHours?: number;
  responsibilities?: string;
  status: ProjectAssignmentStatus;
  assignedBy: Types.ObjectId;
  history: IProjectAssignmentHistoryEntry[];
  createdAt: Date;
  updatedAt: Date;
}

const assignmentHistorySchema = new Schema<IProjectAssignmentHistoryEntry>(
  {
    action: {
      type: String,
      enum: ['created', 'updated', 'status_changed', 'ended'],
      required: true,
    },
    previousAllocation: { type: Number },
    newAllocation: { type: Number },
    previousStatus: { type: String },
    newStatus: { type: String },
    note: { type: String, trim: true, default: '' },
    changedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    changedAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const projectAssignmentSchema = new Schema<IProjectAssignment>(
  {
    projectId: {
      type: Schema.Types.ObjectId,
      ref: 'Project',
      required: true,
    },
    employeeId: {
      type: Schema.Types.ObjectId,
      ref: 'Employee',
      required: true,
    },
    assignedRole: {
      type: String,
      required: true,
      trim: true,
    },
    startDate: {
      type: Date,
      required: true,
    },
    expectedEndDate: {
      type: Date,
    },
    actualEndDate: {
      type: Date,
    },
    allocationPercentage: {
      type: Number,
      required: true,
      min: 1,
      max: 200,
    },
    estimatedWorkingHours: {
      type: Number,
      min: 0,
    },
    responsibilities: {
      type: String,
      trim: true,
      default: '',
    },
    status: {
      type: String,
      enum: ['planned', 'active', 'paused', 'completed', 'cancelled'],
      default: 'active',
    },
    assignedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    history: {
      type: [assignmentHistorySchema],
      default: [],
    },
  },
  {
    timestamps: true,
    collection: 'project_assignments',
  }
);

projectAssignmentSchema.index({ projectId: 1, employeeId: 1, status: 1 });
projectAssignmentSchema.index({ employeeId: 1, status: 1, startDate: 1 });
projectAssignmentSchema.index({ expectedEndDate: 1, status: 1 });

export const ProjectAssignment = model<IProjectAssignment>(
  'ProjectAssignment',
  projectAssignmentSchema
);
