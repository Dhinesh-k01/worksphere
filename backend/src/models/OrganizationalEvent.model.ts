import { Document, Schema, Types, model } from 'mongoose';

export type OrganizationalEventType =
  | 'attendance_checkin'
  | 'attendance_checkout'
  | 'project_assigned'
  | 'task_assigned'
  | 'task_status_changed'
  | 'time_entry_started'
  | 'time_entry_stopped'
  | 'timesheet_submitted'
  | 'timesheet_approved'
  | 'meeting_created'
  | 'meeting_completed'
  | 'ticket_updated'
  | 'reimbursement_submitted'
  | 'document_uploaded'
  | 'project_updated'
  | 'other';

export type EventVisibility = 'organization' | 'team' | 'management';

export interface IOrganizationalEvent extends Document {
  eventId: string;
  eventType: OrganizationalEventType;
  actorUserId: Types.ObjectId;
  relatedEmployeeId?: Types.ObjectId | null;
  relatedProjectId?: Types.ObjectId | null;
  departmentId?: Types.ObjectId | null;
  entityType?: string;
  entityId?: string;
  description: string;
  visibility: EventVisibility;
  metadata?: Record<string, unknown>;
  occurredAt: Date;
  createdAt: Date;
}

const organizationalEventSchema = new Schema<IOrganizationalEvent>(
  {
    eventId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    eventType: {
      type: String,
      enum: [
        'attendance_checkin',
        'attendance_checkout',
        'project_assigned',
        'task_assigned',
        'task_status_changed',
        'time_entry_started',
        'time_entry_stopped',
        'timesheet_submitted',
        'timesheet_approved',
        'meeting_created',
        'meeting_completed',
        'ticket_updated',
        'reimbursement_submitted',
        'document_uploaded',
        'project_updated',
        'other',
      ],
      required: true,
    },
    actorUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    relatedEmployeeId: { type: Schema.Types.ObjectId, ref: 'Employee', default: null },
    relatedProjectId: { type: Schema.Types.ObjectId, ref: 'Project', default: null },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', default: null },
    entityType: { type: String, trim: true, default: '' },
    entityId: { type: String, trim: true, default: '' },
    description: { type: String, required: true, trim: true },
    visibility: {
      type: String,
      enum: ['organization', 'team', 'management'],
      default: 'organization',
    },
    metadata: { type: Schema.Types.Mixed, default: {} },
    occurredAt: { type: Date, default: Date.now },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    collection: 'organizational_events',
  }
);

organizationalEventSchema.index({ occurredAt: -1, eventType: 1 });
organizationalEventSchema.index({ relatedProjectId: 1, occurredAt: -1 });
organizationalEventSchema.index({ relatedEmployeeId: 1, occurredAt: -1 });
organizationalEventSchema.index({ departmentId: 1, occurredAt: -1 });

export const OrganizationalEvent = model<IOrganizationalEvent>(
  'OrganizationalEvent',
  organizationalEventSchema
);
