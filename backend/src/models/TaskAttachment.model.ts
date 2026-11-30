import { Document, Schema, Types, model } from 'mongoose';

export interface ITaskAttachment extends Document {
  taskId: Types.ObjectId;
  uploadedBy: Types.ObjectId;
  fileName: string;
  fileUrl: string;
  mimeType: string;
  sizeBytes?: number;
  createdAt: Date;
  updatedAt: Date;
}

const taskAttachmentSchema = new Schema<ITaskAttachment>(
  {
    taskId: {
      type: Schema.Types.ObjectId,
      ref: 'Task',
      required: true,
    },
    uploadedBy: {
      type: Schema.Types.ObjectId,
      ref: 'Employee',
      required: true,
    },
    fileName: {
      type: String,
      required: true,
      trim: true,
    },
    fileUrl: {
      type: String,
      required: true,
    },
    mimeType: {
      type: String,
      required: true,
    },
    sizeBytes: {
      type: Number,
      min: 0,
    },
  },
  {
    timestamps: true,
    collection: 'task_attachments',
  }
);

taskAttachmentSchema.index({ taskId: 1, createdAt: -1 });

export const TaskAttachment = model<ITaskAttachment>('TaskAttachment', taskAttachmentSchema);
