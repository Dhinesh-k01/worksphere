import { Document, Schema, Types, model } from 'mongoose';

export interface ITaskComment extends Document {
  taskId: Types.ObjectId;
  authorId: Types.ObjectId;
  content: string;
  isEdited: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const taskCommentSchema = new Schema<ITaskComment>(
  {
    taskId: {
      type: Schema.Types.ObjectId,
      ref: 'Task',
      required: true,
    },
    authorId: {
      type: Schema.Types.ObjectId,
      ref: 'Employee',
      required: true,
    },
    content: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2000,
    },
    isEdited: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
    collection: 'task_comments',
  }
);

taskCommentSchema.index({ taskId: 1, createdAt: -1 });

export const TaskComment = model<ITaskComment>('TaskComment', taskCommentSchema);
