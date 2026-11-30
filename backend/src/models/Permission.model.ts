import { Document, Schema, model } from 'mongoose';

export interface IPermission extends Document {
  key: string;
  module: string;
  description: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const permissionSchema = new Schema<IPermission>(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
    },
    module: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
    description: {
      type: String,
      required: true,
      trim: true,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
    collection: 'permissions',
  }
);

permissionSchema.index({ module: 1, isActive: 1 });

export const Permission = model<IPermission>('Permission', permissionSchema);
