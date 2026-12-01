import { Document, Schema, Types, model } from 'mongoose';

export type EmploymentStatus = 'active' | 'inactive' | 'on_leave' | 'terminated';

export interface IEmployeeAddress {
  street?: string;
  city?: string;
  state?: string;
  country?: string;
  postalCode?: string;
}

export interface IEmployeeDocumentItem {
  name: string;
  url: string;
  mimeType: string;
  sizeBytes?: number;
  uploadedAt: Date;
}

export interface IEmployee extends Document {
  employeeCode: string;
  userId?: Types.ObjectId;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  countryCode: string;
  mobileNumber: string;
  phoneE164: string;
  departmentId: Types.ObjectId;
  designation: string;
  joiningDate: Date;
  dateOfBirth?: Date;
  hideBirthday?: boolean;
  gender?: 'male' | 'female' | 'non_binary' | 'prefer_not_to_say';
  personalEmail?: string;
  workLocation?: string;
  employeeType?: 'full_time' | 'part_time' | 'contract' | 'intern';
  emergencyContact?: {
    name?: string;
    relationship?: string;
    phone?: string;
  };
  skills?: string[];
  certifications?: string[];
  qualifications?: string[];
  employmentStatus: EmploymentStatus;
  reportingManagerId?: Types.ObjectId;
  profilePhotoUrl?: string;
  documents: IEmployeeDocumentItem[];
  address?: IEmployeeAddress;
  createdAt: Date;
  updatedAt: Date;
}

const addressSchema = new Schema<IEmployeeAddress>(
  {
    street: { type: String, trim: true },
    city: { type: String, trim: true },
    state: { type: String, trim: true },
    country: { type: String, trim: true },
    postalCode: { type: String, trim: true },
  },
  { _id: false }
);

const employeeDocumentSchema = new Schema<IEmployeeDocumentItem>(
  {
    name: { type: String, required: true, trim: true },
    url: { type: String, required: true },
    mimeType: { type: String, required: true },
    sizeBytes: { type: Number },
    uploadedAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const employeeSchema = new Schema<IEmployee>(
  {
    employeeCode: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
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
    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
    },
    phone: {
      type: String,
      required: true,
      trim: true,
    },
    countryCode: {
      type: String,
      default: '+91',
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
    departmentId: {
      type: Schema.Types.ObjectId,
      ref: 'Department',
      required: true,
    },
    designation: {
      type: String,
      required: true,
      trim: true,
    },
    joiningDate: {
      type: Date,
      required: true,
    },
    dateOfBirth: {
      type: Date,
    },
    hideBirthday: {
      type: Boolean,
      default: false,
    },
    gender: {
      type: String,
      enum: ['male', 'female', 'non_binary', 'prefer_not_to_say'],
    },
    personalEmail: {
      type: String,
      trim: true,
      lowercase: true,
    },
    workLocation: {
      type: String,
      trim: true,
      default: '',
    },
    employeeType: {
      type: String,
      enum: ['full_time', 'part_time', 'contract', 'intern'],
      default: 'full_time',
    },
    emergencyContact: {
      name: { type: String, trim: true },
      relationship: { type: String, trim: true },
      phone: { type: String, trim: true },
    },
    skills: {
      type: [String],
      default: [],
    },
    certifications: {
      type: [String],
      default: [],
    },
    qualifications: {
      type: [String],
      default: [],
    },
    employmentStatus: {
      type: String,
      enum: ['active', 'inactive', 'on_leave', 'terminated'],
      default: 'active',
    },
    reportingManagerId: {
      type: Schema.Types.ObjectId,
      ref: 'Employee',
    },
    profilePhotoUrl: {
      type: String,
    },
    documents: {
      type: [employeeDocumentSchema],
      default: [],
      validate: {
        validator: (val: IEmployeeDocumentItem[]) => val.length <= 20,
        message: 'Employee documents cannot exceed 20 items.',
      },
    },
    address: addressSchema,
  },
  {
    timestamps: true,
    collection: 'employees',
  }
);

employeeSchema.index({ departmentId: 1, employmentStatus: 1 });
employeeSchema.index({ designation: 1 });
employeeSchema.index({ reportingManagerId: 1 }, { sparse: true });
employeeSchema.index({ userId: 1 }, { sparse: true });
employeeSchema.index({
  firstName: 'text',
  lastName: 'text',
  email: 'text',
  employeeCode: 'text',
  designation: 'text',
});

export const Employee = model<IEmployee>('Employee', employeeSchema);
