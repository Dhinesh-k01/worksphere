import { Document, Schema, Types, model } from 'mongoose';

export type ClientType =
  | 'enterprise'
  | 'mid_market'
  | 'smb'
  | 'startup'
  | 'government'
  | 'individual'
  | 'other';

export type ClientStatus = 'active' | 'inactive' | 'onboarding' | 'archived';

export type ClientCommunicationType = 'note' | 'call' | 'email' | 'meeting';

export interface IClientAddress {
  line1?: string;
  line2?: string;
  city?: string;
  state?: string;
  country?: string;
  postalCode?: string;
}

export interface IClientAlternateContact {
  name?: string;
  email?: string;
  phoneCountryCode?: string;
  phoneNumber?: string;
  phoneE164?: string;
}

export interface IClientTaxInfo {
  gstNumber?: string;
  panNumber?: string;
  taxId?: string;
}

export interface IClientDocument {
  _id?: Types.ObjectId;
  name: string;
  url: string;
  mimeType: string;
  sizeBytes?: number;
  uploadedBy: Types.ObjectId;
  uploadedAt: Date;
}

export interface IClientCommunicationEntry {
  _id?: Types.ObjectId;
  type: ClientCommunicationType;
  summary: string;
  details?: string;
  createdBy: Types.ObjectId;
  createdAt: Date;
}

export interface IClient extends Document {
  clientId: string;
  companyName: string;
  companyNameNormalized: string;
  clientType: ClientType;
  primaryContactPerson: string;
  contactEmail: string;
  phoneCountryCode: string;
  phoneNumber: string;
  phoneE164: string;
  alternateContact?: IClientAlternateContact;
  billingAddress?: IClientAddress;
  registeredAddress?: IClientAddress;
  taxInfo?: IClientTaxInfo;
  website?: string;
  industry?: string;
  accountManagerId?: Types.ObjectId | null;
  status: ClientStatus;
  isActive: boolean;
  notes?: string;
  documents: IClientDocument[];
  communicationHistory: IClientCommunicationEntry[];
  createdBy?: Types.ObjectId;
  updatedBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const addressSchema = new Schema<IClientAddress>(
  {
    line1: { type: String, trim: true, default: '' },
    line2: { type: String, trim: true, default: '' },
    city: { type: String, trim: true, default: '' },
    state: { type: String, trim: true, default: '' },
    country: { type: String, trim: true, default: 'India' },
    postalCode: { type: String, trim: true, default: '' },
  },
  { _id: false }
);

const alternateContactSchema = new Schema<IClientAlternateContact>(
  {
    name: { type: String, trim: true, default: '' },
    email: { type: String, trim: true, lowercase: true, default: '' },
    phoneCountryCode: { type: String, trim: true, default: '+91' },
    phoneNumber: { type: String, trim: true, default: '' },
    phoneE164: { type: String, trim: true, default: '' },
  },
  { _id: false }
);

const taxInfoSchema = new Schema<IClientTaxInfo>(
  {
    gstNumber: { type: String, trim: true, uppercase: true, default: '' },
    panNumber: { type: String, trim: true, uppercase: true, default: '' },
    taxId: { type: String, trim: true, default: '' },
  },
  { _id: false }
);

const clientDocumentSchema = new Schema<IClientDocument>(
  {
    name: { type: String, required: true, trim: true },
    url: { type: String, required: true, trim: true },
    mimeType: { type: String, required: true, trim: true },
    sizeBytes: { type: Number, min: 0 },
    uploadedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    uploadedAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const clientCommunicationSchema = new Schema<IClientCommunicationEntry>(
  {
    type: {
      type: String,
      enum: ['note', 'call', 'email', 'meeting'],
      default: 'note',
    },
    summary: { type: String, required: true, trim: true },
    details: { type: String, trim: true, default: '' },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const clientSchema = new Schema<IClient>(
  {
    clientId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },
    companyName: {
      type: String,
      required: true,
      trim: true,
    },
    companyNameNormalized: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
    },
    clientType: {
      type: String,
      enum: ['enterprise', 'mid_market', 'smb', 'startup', 'government', 'individual', 'other'],
      default: 'enterprise',
    },
    primaryContactPerson: {
      type: String,
      required: true,
      trim: true,
    },
    contactEmail: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
    phoneCountryCode: {
      type: String,
      required: true,
      trim: true,
      default: '+91',
    },
    phoneNumber: {
      type: String,
      required: true,
      trim: true,
    },
    phoneE164: {
      type: String,
      required: true,
      trim: true,
    },
    alternateContact: {
      type: alternateContactSchema,
      default: () => ({}),
    },
    billingAddress: {
      type: addressSchema,
      default: () => ({}),
    },
    registeredAddress: {
      type: addressSchema,
      default: () => ({}),
    },
    taxInfo: {
      type: taxInfoSchema,
      default: () => ({}),
    },
    website: {
      type: String,
      trim: true,
      default: '',
    },
    industry: {
      type: String,
      trim: true,
      default: '',
    },
    accountManagerId: {
      type: Schema.Types.ObjectId,
      ref: 'Employee',
      default: null,
    },
    status: {
      type: String,
      enum: ['active', 'inactive', 'onboarding', 'archived'],
      default: 'active',
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    notes: {
      type: String,
      trim: true,
      default: '',
    },
    documents: {
      type: [clientDocumentSchema],
      default: [],
    },
    communicationHistory: {
      type: [clientCommunicationSchema],
      default: [],
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    updatedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  {
    timestamps: true,
    collection: 'clients',
  }
);

clientSchema.index({ status: 1, isActive: 1 });
clientSchema.index({ clientType: 1 });
clientSchema.index({ accountManagerId: 1 });
clientSchema.index({ industry: 1 });
clientSchema.index({ contactEmail: 1 });
clientSchema.index({ companyName: 'text', clientId: 'text', primaryContactPerson: 'text', contactEmail: 'text', industry: 'text' });

export const Client = model<IClient>('Client', clientSchema);
