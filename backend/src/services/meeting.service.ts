import { Types } from 'mongoose';
import { Meeting } from '../models/index.js';
import { MeetingStatus, MeetingType, ParticipantAttendanceStatus } from '../models/Meeting.model.js';
import { auditLogRepository } from '../repositories/auditLog.repository.js';
import { AuthenticatedUser } from '../types/auth.types.js';
import { PaginationOptions } from '../types/pagination.types.js';
import { ApiError } from '../utils/ApiError.js';
import { escapeRegex } from '../utils/regex.js';
import { RequestMeta } from './auth.service.js';
import { eventsRecorderService } from './eventsRecorder.service.js';
import { notificationService } from './notification.service.js';

const POPULATE_MEETING = [
  { path: 'projectId', select: 'name code' },
  { path: 'clientId', select: 'clientId companyName' },
  { path: 'organizerUserId', select: 'firstName lastName email' },
  { path: 'participants.userId', select: 'firstName lastName email' },
  { path: 'actionItems.assigneeEmployeeId', select: 'firstName lastName employeeCode' },
  { path: 'history.actorUserId', select: 'firstName lastName email' },
];

export class MeetingService {
  async listMeetings(
    pagination: PaginationOptions,
    filters: {
      status?: MeetingStatus;
      meetingType?: MeetingType;
      projectId?: string;
      clientId?: string;
    } = {}
  ) {
    const query: Record<string, unknown> = {};
    if (filters.status) query.status = filters.status;
    if (filters.meetingType) query.meetingType = filters.meetingType;
    if (filters.projectId) query.projectId = new Types.ObjectId(filters.projectId);
    if (filters.clientId) query.clientId = new Types.ObjectId(filters.clientId);

    if (pagination.search) {
      const rx = escapeRegex(pagination.search);
      query.$or = [
        { title: { $regex: rx, $options: 'i' } },
        { agenda: { $regex: rx, $options: 'i' } },
      ];
    }

    const skip = (pagination.page - 1) * pagination.limit;
    const [items, totalItems] = await Promise.all([
      Meeting.find(query)
        .populate(POPULATE_MEETING)
        .sort({ startTime: -1 })
        .skip(skip)
        .limit(pagination.limit)
        .lean(),
      Meeting.countDocuments(query),
    ]);

    const totalPages = Math.max(1, Math.ceil(totalItems / pagination.limit));
    return {
      items,
      meta: {
        page: pagination.page,
        limit: pagination.limit,
        totalItems,
        totalPages,
        hasNextPage: pagination.page < totalPages,
        hasPrevPage: pagination.page > 1,
      },
    };
  }

  async getMeetingById(id: string) {
    const meeting = await Meeting.findById(id).populate(POPULATE_MEETING).lean();
    if (!meeting) throw new ApiError(404, 'Meeting not found');
    return meeting;
  }

  async createMeeting(
    input: {
      title: string;
      description?: string;
      meetingType?: MeetingType;
      projectId?: string | null;
      clientId?: string | null;
      participantUserIds?: string[];
      externalClientContacts?: Array<{ name: string; email: string }>;
      startTime: Date;
      endTime: Date;
      locationOrLink?: string;
      agenda?: string;
      followUpDate?: Date | null;
    },
    actor: AuthenticatedUser,
    meta: RequestMeta
  ) {
    const participantIds = Array.from(
      new Set([actor.userId, ...(input.participantUserIds ?? [])])
    );

    const created = await Meeting.create({
      title: input.title.trim(),
      description: input.description?.trim() ?? '',
      meetingType: input.meetingType ?? 'other',
      projectId: input.projectId ? new Types.ObjectId(input.projectId) : null,
      clientId: input.clientId ? new Types.ObjectId(input.clientId) : null,
      organizerUserId: new Types.ObjectId(actor.userId),
      participants: participantIds.map((uid) => ({
        userId: new Types.ObjectId(uid),
        attendanceStatus: uid === actor.userId ? 'accepted' : 'invited',
      })),
      externalClientContacts: input.externalClientContacts ?? [],
      startTime: input.startTime,
      endTime: input.endTime,
      locationOrLink: input.locationOrLink?.trim() ?? '',
      agenda: input.agenda?.trim() ?? '',
      followUpDate: input.followUpDate ?? null,
      status: 'scheduled',
      history: [
        {
          action: 'created',
          note: `Scheduled meeting with ${participantIds.length} participant(s)`,
          actorUserId: new Types.ObjectId(actor.userId),
          actorAt: new Date(),
        },
      ],
    });

    await Promise.all([
      auditLogRepository.create({
        actorUserId: actor.userId as unknown as never,
        action: 'meeting.create',
        entityType: 'Meeting',
        entityId: created._id as never,
        metadata: { title: created.title, startTime: created.startTime },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      }),
      eventsRecorderService.recordEvent({
        eventType: 'meeting_created',
        actorUserId: actor.userId,
        relatedProjectId: input.projectId ?? null,
        entityType: 'Meeting',
        entityId: String(created._id),
        description: `Scheduled meeting "${created.title}"`,
      }),
      ...participantIds
        .filter((uid) => uid !== actor.userId)
        .map((uid) =>
          notificationService.notifyUser({
            recipientUserId: uid,
            title: 'Meeting Invitation',
            message: `${actor.firstName} ${actor.lastName} invited you to "${created.title}".`,
            type: 'system',
            entityType: 'Meeting',
            entityId: String(created._id),
            actionUrl: '/meetings',
            actionLabel: 'View Meeting',
          })
        ),
    ]);

    return this.getMeetingById(String(created._id));
  }

  async updateMeeting(
    id: string,
    input: {
      title?: string;
      description?: string;
      meetingType?: MeetingType;
      startTime?: Date;
      endTime?: Date;
      locationOrLink?: string;
      agenda?: string;
      notes?: string;
      followUpDate?: Date | null;
      status?: MeetingStatus;
      cancellationReason?: string;
      participantUserIds?: string[];
      participantAttendance?: Array<{
        userId: string;
        attendanceStatus: ParticipantAttendanceStatus;
      }>;
    },
    actor: AuthenticatedUser,
    meta: RequestMeta
  ) {
    const meeting = await Meeting.findById(id);
    if (!meeting) throw new ApiError(404, 'Meeting not found');

    const prevStatus = meeting.status;
    const changeNotes: string[] = [];

    if (input.title !== undefined && input.title.trim() !== meeting.title) {
      meeting.title = input.title.trim();
      changeNotes.push('Updated title');
    }
    if (input.description !== undefined) meeting.description = input.description.trim();
    if (input.meetingType !== undefined && input.meetingType !== meeting.meetingType) {
      meeting.meetingType = input.meetingType;
      changeNotes.push(`Changed type to ${input.meetingType.replace(/_/g, ' ')}`);
    }
    if (input.startTime !== undefined) {
      meeting.startTime = input.startTime;
      changeNotes.push('Updated start time');
    }
    if (input.endTime !== undefined) {
      meeting.endTime = input.endTime;
      changeNotes.push('Updated end time');
    }
    if (meeting.endTime <= meeting.startTime) {
      throw new ApiError(400, 'End time must be after start time');
    }
    if (input.locationOrLink !== undefined && input.locationOrLink.trim() !== (meeting.locationOrLink ?? '')) {
      meeting.locationOrLink = input.locationOrLink.trim();
      changeNotes.push('Updated location/link');
    }
    if (input.agenda !== undefined && input.agenda.trim() !== (meeting.agenda ?? '')) {
      meeting.agenda = input.agenda.trim();
      changeNotes.push('Updated agenda');
    }
    if (input.notes !== undefined && input.notes.trim() !== (meeting.notes ?? '')) {
      meeting.notes = input.notes.trim();
      changeNotes.push('Updated meeting notes');
    }
    if (input.followUpDate !== undefined) meeting.followUpDate = input.followUpDate;
    if (input.cancellationReason !== undefined) {
      meeting.cancellationReason = input.cancellationReason.trim();
    }

    const newlyAddedParticipantIds: string[] = [];
    if (input.participantUserIds) {
      const existingStatusByUid = new Map(
        meeting.participants.map((p) => [String(p.userId), p.attendanceStatus])
      );
      const nextIds = Array.from(
        new Set([String(meeting.organizerUserId), ...input.participantUserIds])
      );
      for (const uid of nextIds) {
        if (!existingStatusByUid.has(uid) && uid !== actor.userId) {
          newlyAddedParticipantIds.push(uid);
        }
      }
      meeting.participants = nextIds.map((uid) => ({
        userId: new Types.ObjectId(uid),
        attendanceStatus: existingStatusByUid.get(uid) ?? (uid === String(meeting.organizerUserId) ? 'accepted' : 'invited'),
      }));
      changeNotes.push(`Updated participants (${nextIds.length} total)`);
    }

    if (input.participantAttendance) {
      const statusMap = new Map(
        input.participantAttendance.map((p) => [p.userId, p.attendanceStatus])
      );
      for (const p of meeting.participants) {
        const next = statusMap.get(String(p.userId));
        if (next) p.attendanceStatus = next;
      }
      changeNotes.push('Updated participant attendance');
    }

    if (input.status !== undefined && input.status !== prevStatus) {
      meeting.status = input.status;
      if (input.status === 'completed') {
        meeting.completedAt = new Date();
      }
      changeNotes.push(`Status changed from ${prevStatus} to ${input.status}`);
    }

    meeting.history.unshift({
      action: 'updated',
      note: changeNotes.length > 0 ? changeNotes.join('; ') : 'Meeting updated',
      actorUserId: new Types.ObjectId(actor.userId),
      actorAt: new Date(),
    });

    await meeting.save();

    if (newlyAddedParticipantIds.length > 0) {
      await Promise.all(
        newlyAddedParticipantIds.map((uid) =>
          notificationService.notifyUser({
            recipientUserId: uid,
            title: 'Meeting Invitation',
            message: `${actor.firstName} ${actor.lastName} added you to "${meeting.title}".`,
            type: 'meeting_reminder',
            entityType: 'Meeting',
            entityId: String(meeting._id),
            actionUrl: '/meetings',
            actionLabel: 'View Meeting',
          })
        )
      );
    }

    await auditLogRepository.create({
      actorUserId: actor.userId as unknown as never,
      action: 'meeting.update',
      entityType: 'Meeting',
      entityId: id as unknown as never,
      metadata: { prevStatus, newStatus: meeting.status },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    if (input.status === 'completed' && prevStatus !== 'completed') {
      await eventsRecorderService.recordEvent({
        eventType: 'meeting_completed',
        actorUserId: actor.userId,
        relatedProjectId: meeting.projectId ? String(meeting.projectId) : null,
        entityType: 'Meeting',
        entityId: id,
        description: `Completed meeting "${meeting.title}"`,
      });
    }

    return this.getMeetingById(id);
  }

  async addActionItem(
    id: string,
    input: { title: string; assigneeEmployeeId?: string | null; dueDate?: Date | null },
    actor?: AuthenticatedUser
  ) {
    const meeting = await Meeting.findById(id);
    if (!meeting) throw new ApiError(404, 'Meeting not found');

    meeting.actionItems.push({
      title: input.title.trim(),
      assigneeEmployeeId: input.assigneeEmployeeId
        ? new Types.ObjectId(input.assigneeEmployeeId)
        : null,
      dueDate: input.dueDate ?? null,
      status: 'pending',
    });
    meeting.history.unshift({
      action: 'action_item_added',
      note: `Added action item: "${input.title.trim()}"`,
      actorUserId: actor ? new Types.ObjectId(actor.userId) : null,
      actorAt: new Date(),
    });
    await meeting.save();
    return this.getMeetingById(id);
  }

  async updateActionItemStatus(
    id: string,
    actionItemId: string,
    payload:
      | 'pending'
      | 'in_progress'
      | 'completed'
      | { title?: string; status?: 'pending' | 'in_progress' | 'completed' },
    actor?: AuthenticatedUser
  ) {
    const meeting = await Meeting.findById(id);
    if (!meeting) throw new ApiError(404, 'Meeting not found');

    const item = meeting.actionItems.find((a) => String(a._id) === actionItemId);
    if (!item) throw new ApiError(404, 'Action item not found');

    const notes: string[] = [];
    if (typeof payload === 'string') {
      if (item.status !== payload) {
        notes.push(`Action item "${item.title}" status -> ${payload}`);
        item.status = payload;
      }
    } else {
      if (payload.title !== undefined && payload.title.trim() !== item.title) {
        notes.push(`Renamed action item "${item.title}" -> "${payload.title.trim()}"`);
        item.title = payload.title.trim();
      }
      if (payload.status !== undefined && payload.status !== item.status) {
        notes.push(`Action item "${item.title}" status -> ${payload.status}`);
        item.status = payload.status;
      }
    }

    if (notes.length > 0) {
      meeting.history.unshift({
        action: 'action_item_updated',
        note: notes.join('; '),
        actorUserId: actor ? new Types.ObjectId(actor.userId) : null,
        actorAt: new Date(),
      });
    }

    await meeting.save();
    return this.getMeetingById(id);
  }
}

export const meetingService = new MeetingService();
