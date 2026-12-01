import { Document, Schema, Types, model } from 'mongoose';

export type UserStatus = 'invited' | 'active' | 'disabled';

export interface IUser extends Document {
  email: string;
  passwordHash: string;
  firstName: string;
  lastName: string;
  countryCode?: string;
  mobileNumber?: string;
  phoneE164?: string;
  profilePhotoUrl?: string;
  roles: Types.ObjectId[];
  employeeId?: Types.ObjectId;
  clientId?: Types.ObjectId;
  status: UserStatus;
  isActive: boolean;
  /** True while the account still uses the admin-issued default password. */
  mustChangePassword: boolean;
  inviteTokenHash?: string;
  inviteExpiresAt?: Date;
  inviteUsedAt?: Date;
  invitedByUserId?: Types.ObjectId;
  disabledAt?: Date;
  disabledByUserId?: Types.ObjectId;
  disabledReason?: string;
  lastLoginAt?: Date;
  passwordResetTokenHash?: string;
  passwordResetExpiresAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    firstName: {
      type: String,
      required: true,
      trim: true,
    },
    lastName: {
      type: String,
      required: false,
      default: '',
      trim: true,
    },
    countryCode: {
      type: String,
      trim: true,
    },
    mobileNumber: {
      type: String,
      trim: true,
    },
    phoneE164: {
      type: String,
      trim: true,
    },
    profilePhotoUrl: {
      type: String,
      trim: true,
      default: '',
    },
    roles: [
      {
        type: Schema.Types.ObjectId,
        ref: 'Role',
        required: true,
      },
    ],
    employeeId: {
      type: Schema.Types.ObjectId,
      ref: 'Employee',
    },
    clientId: {
      type: Schema.Types.ObjectId,
      ref: 'Client',
    },
    status: {
      type: String,
      enum: ['invited', 'active', 'disabled'],
      default: 'active',
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    mustChangePassword: {
      type: Boolean,
      default: false,
    },
    inviteTokenHash: {
      type: String,
      select: false,
    },
    inviteExpiresAt: {
      type: Date,
      select: false,
    },
    inviteUsedAt: {
      type: Date,
    },
    invitedByUserId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    disabledAt: {
      type: Date,
    },
    disabledByUserId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    disabledReason: {
      type: String,
      trim: true,
    },
    lastLoginAt: {
      type: Date,
    },
    passwordResetTokenHash: {
      type: String,
      select: false,
    },
    passwordResetExpiresAt: {
      type: Date,
      select: false,
    },
  },
  {
    timestamps: true,
    collection: 'users',
  }
);

userSchema.index({ employeeId: 1 }, { sparse: true });
userSchema.index({ isActive: 1 });

export const User = model<IUser>('User', userSchema);
