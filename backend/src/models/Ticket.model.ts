import { Document, Schema, Types, model } from 'mongoose';

export type TicketCategory =
  | 'bug'
  | 'feature'
  | 'support'
  | 'access'
  | 'billing'
  | 'infrastructure'
  | 'other';

export type TicketPriority = 'low' | 'medium' | 'high' | 'critical';

export type TicketStatus =
  | 'open'
  | 'assigned'
  | 'in_progress'
  | 'waiting_for_response'
  | 'on_hold'
  | 'resolved'
  | 'closed'
  | 'reopened';

export interface ITicketComment {
  _id?: Types.ObjectId;
  body: string;
  isInternal: boolean;
  authorUserId: Types.ObjectId;
  createdAt: Date;
}

export interface ITicketAttachment {
  _id?: Types.ObjectId;
  name: string;
  url: string;
  mimeType: string;
  sizeBytes?: number;
  uploadedBy: Types.ObjectId;
  uploadedAt: Date;
}

export interface ITicketHistoryEntry {
  _id?: Types.ObjectId;
  action: string;
  fromStatus?: string;
  toStatus?: string;
  fromPriority?: string;
  toPriority?: string;
  note?: string;
  actorUserId: Types.ObjectId;
  actorAt: Date;
}

export interface ITicket extends Document {
  ticketId: string;
  subject: string;
  description: string;
  category: TicketCategory;
  projectId?: Types.ObjectId | null;
  clientId?: Types.ObjectId | null;
  raisedByUserId: Types.ObjectId;
  raisedByType: 'employee' | 'client' | 'management';
  assignedEmployeeId?: Types.ObjectId | null;
  assignedTeam?: string;
  priority: TicketPriority;
  status: TicketStatus;
  dueDate?: Date | null;
  slaMinutes: number;
  slaDueAt?: Date | null;
  escalated: boolean;
  escalatedAt?: Date | null;
  escalationReason?: string;
  resolutionDetails?: string;
  resolvedAt?: Date | null;
  closedAt?: Date | null;
  reopenCount: number;
  attachments: ITicketAttachment[];
  comments: ITicketComment[];
  history: ITicketHistoryEntry[];
  createdAt: Date;
  updatedAt: Date;
}

const ticketAttachmentSchema = new Schema<ITicketAttachment>(
  {
    name: { type: String, required: true, trim: true },
    url: { type: String, required: true, trim: true },
    mimeType: { type: String, default: 'application/octet-stream' },
    sizeBytes: { type: Number, min: 0 },
    uploadedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    uploadedAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const ticketCommentSchema = new Schema<ITicketComment>(
  {
    body: { type: String, required: true, trim: true },
    isInternal: { type: Boolean, default: false },
    authorUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const ticketHistorySchema = new Schema<ITicketHistoryEntry>(
  {
    action: { type: String, required: true, trim: true },
    fromStatus: { type: String },
    toStatus: { type: String },
    fromPriority: { type: String },
    toPriority: { type: String },
    note: { type: String, trim: true, default: '' },
    actorUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    actorAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const ticketSchema = new Schema<ITicket>(
  {
    ticketId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },
    subject: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      required: true,
      trim: true,
    },
    category: {
      type: String,
      enum: ['bug', 'feature', 'support', 'access', 'billing', 'infrastructure', 'other'],
      default: 'support',
    },
    projectId: {
      type: Schema.Types.ObjectId,
      ref: 'Project',
      default: null,
    },
    clientId: {
      type: Schema.Types.ObjectId,
      ref: 'Client',
      default: null,
    },
    raisedByUserId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    raisedByType: {
      type: String,
      enum: ['employee', 'client', 'management'],
      default: 'employee',
    },
    assignedEmployeeId: {
      type: Schema.Types.ObjectId,
      ref: 'Employee',
      default: null,
    },
    assignedTeam: {
      type: String,
      trim: true,
      default: '',
    },
    priority: {
      type: String,
      enum: ['low', 'medium', 'high', 'critical'],
      default: 'medium',
    },
    status: {
      type: String,
      enum: [
        'open',
        'assigned',
        'in_progress',
        'waiting_for_response',
        'on_hold',
        'resolved',
        'closed',
        'reopened',
      ],
      default: 'open',
    },
    dueDate: {
      type: Date,
      default: null,
    },
    slaMinutes: {
      type: Number,
      min: 1,
      default: 1440,
    },
    slaDueAt: {
      type: Date,
      default: null,
    },
    escalated: {
      type: Boolean,
      default: false,
    },
    escalatedAt: {
      type: Date,
      default: null,
    },
    escalationReason: {
      type: String,
      trim: true,
      default: '',
    },
    resolutionDetails: {
      type: String,
      trim: true,
      default: '',
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
    closedAt: {
      type: Date,
      default: null,
    },
    reopenCount: {
      type: Number,
      min: 0,
      default: 0,
    },
    attachments: {
      type: [ticketAttachmentSchema],
      default: [],
    },
    comments: {
      type: [ticketCommentSchema],
      default: [],
    },
    history: {
      type: [ticketHistorySchema],
      default: [],
    },
  },
  {
    timestamps: true,
    collection: 'tickets',
  }
);

ticketSchema.index({ status: 1, priority: 1 });
ticketSchema.index({ assignedEmployeeId: 1, status: 1 });
ticketSchema.index({ projectId: 1, status: 1 });
ticketSchema.index({ clientId: 1, status: 1 });
ticketSchema.index({ raisedByUserId: 1 });
ticketSchema.index({ slaDueAt: 1, status: 1 });

export const Ticket = model<ITicket>('Ticket', ticketSchema);
