import { Document, Schema, Types, model } from 'mongoose';

export type IdentityType = 'email' | 'phone';

export interface IIdentityRegistry extends Document {
  type: IdentityType;
  value: string;
  userId?: Types.ObjectId;
  employeeId?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const identityRegistrySchema = new Schema<IIdentityRegistry>(
  {
    type: {
      type: String,
      enum: ['email', 'phone'],
      required: true,
    },
    value: {
      type: String,
      required: true,
      trim: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    employeeId: {
      type: Schema.Types.ObjectId,
      ref: 'Employee',
    },
  },
  {
    timestamps: true,
    collection: 'identity_registry',
  }
);

identityRegistrySchema.index({ type: 1, value: 1 }, { unique: true });
identityRegistrySchema.index({ userId: 1 }, { sparse: true });
identityRegistrySchema.index({ employeeId: 1 }, { sparse: true });

export const IdentityRegistry = model<IIdentityRegistry>(
  'IdentityRegistry',
  identityRegistrySchema
);
