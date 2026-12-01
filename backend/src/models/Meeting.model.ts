import { Document, Schema, Types, model } from 'mongoose';

export type MeetingType =
  | 'standup'
  | 'sprint_planning'
  | 'client_review'
  | 'one_on_one'
  | 'all_hands'
  | 'retrospective'
  | 'other';

export type MeetingStatus =
  | 'scheduled'
  | 'in_progress'
  | 'completed'
  | 'cancelled'
  | 'rescheduled';

export type ParticipantAttendanceStatus =
  | 'invited'
  | 'accepted'
  | 'attended'
  | 'absent'
  | 'declined';

export interface IMeetingParticipant {
  userId: Types.ObjectId;
  attendanceStatus: ParticipantAttendanceStatus;
}

export interface IMeetingActionItem {
  _id?: Types.ObjectId;
  title: string;
  assigneeEmployeeId?: Types.ObjectId | null;
  dueDate?: Date | null;
  status: 'pending' | 'in_progress' | 'completed';
}

export interface IMeetingHistoryEntry {
  _id?: Types.ObjectId;
  action: string;
  note?: string;
  actorUserId?: Types.ObjectId | null;
  actorAt: Date;
}

export interface IMeeting extends Document {
  title: string;
  description?: string;
  meetingType: MeetingType;
  projectId?: Types.ObjectId | null;
  clientId?: Types.ObjectId | null;
  organizerUserId: Types.ObjectId;
  participants: IMeetingParticipant[];
  externalClientContacts: Array<{ name: string; email: string }>;
  startTime: Date;
  endTime: Date;
  locationOrLink?: string;
  agenda?: string;
  notes?: string;
  actionItems: IMeetingActionItem[];
  followUpDate?: Date | null;
  status: MeetingStatus;
  completedAt?: Date | null;
  cancellationReason?: string;
  history: IMeetingHistoryEntry[];
  createdAt: Date;
  updatedAt: Date;
}

const participantSchema = new Schema<IMeetingParticipant>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    attendanceStatus: {
      type: String,
      enum: ['invited', 'accepted', 'attended', 'absent', 'declined'],
      default: 'invited',
    },
  },
  { _id: false }
);

const actionItemSchema = new Schema<IMeetingActionItem>(
  {
    title: { type: String, required: true, trim: true },
    assigneeEmployeeId: { type: Schema.Types.ObjectId, ref: 'Employee', default: null },
    dueDate: { type: Date, default: null },
    status: {
      type: String,
      enum: ['pending', 'in_progress', 'completed'],
      default: 'pending',
    },
  },
  { _id: true }
);

const meetingSchema = new Schema<IMeeting>(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, trim: true, default: '' },
    meetingType: {
      type: String,
      enum: [
        'standup',
        'sprint_planning',
        'client_review',
        'one_on_one',
        'all_hands',
        'retrospective',
        'other',
      ],
      default: 'other',
    },
    projectId: { type: Schema.Types.ObjectId, ref: 'Project', default: null },
    clientId: { type: Schema.Types.ObjectId, ref: 'Client', default: null },
    organizerUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    participants: { type: [participantSchema], default: [] },
    externalClientContacts: {
      type: [{ name: String, email: String }],
      default: [],
    },
    startTime: { type: Date, required: true },
    endTime: { type: Date, required: true },
    locationOrLink: { type: String, trim: true, default: '' },
    agenda: { type: String, trim: true, default: '' },
    notes: { type: String, trim: true, default: '' },
    actionItems: { type: [actionItemSchema], default: [] },
    followUpDate: { type: Date, default: null },
    status: {
      type: String,
      enum: ['scheduled', 'in_progress', 'completed', 'cancelled', 'rescheduled'],
      default: 'scheduled',
    },
    completedAt: { type: Date, default: null },
    cancellationReason: { type: String, trim: true, default: '' },
    history: {
      type: [
        {
          action: { type: String, required: true, trim: true },
          note: { type: String, trim: true, default: '' },
          actorUserId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
          actorAt: { type: Date, default: Date.now },
        },
      ],
      default: [],
    },
  },
  {
    timestamps: true,
    collection: 'meetings',
  }
);

meetingSchema.index({ startTime: -1, status: 1 });
meetingSchema.index({ projectId: 1, startTime: -1 });
meetingSchema.index({ 'participants.userId': 1, startTime: -1 });

export const Meeting = model<IMeeting>('Meeting', meetingSchema);
