import crypto from 'node:crypto';
import { Types } from 'mongoose';
import { OrganizationalEvent } from '../models/index.js';
import {
  EventVisibility,
  OrganizationalEventType,
} from '../models/OrganizationalEvent.model.js';
import { PaginationOptions } from '../types/pagination.types.js';
import { escapeRegex } from '../utils/regex.js';

export const generateEventId = (): string =>
  `EVT-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

export class EventsRecorderService {
  async recordEvent(input: {
    eventType: OrganizationalEventType;
    actorUserId: string;
    relatedEmployeeId?: string | null;
    relatedProjectId?: string | null;
    departmentId?: string | null;
    entityType?: string;
    entityId?: string;
    description: string;
    visibility?: EventVisibility;
    metadata?: Record<string, unknown>;
  }) {
    try {
      return await OrganizationalEvent.create({
        eventId: generateEventId(),
        eventType: input.eventType,
        actorUserId: new Types.ObjectId(input.actorUserId),
        relatedEmployeeId: input.relatedEmployeeId
          ? new Types.ObjectId(input.relatedEmployeeId)
          : null,
        relatedProjectId: input.relatedProjectId
          ? new Types.ObjectId(input.relatedProjectId)
          : null,
        departmentId: input.departmentId ? new Types.ObjectId(input.departmentId) : null,
        entityType: input.entityType ?? '',
        entityId: input.entityId ?? '',
        description: input.description,
        visibility: input.visibility ?? 'organization',
        metadata: input.metadata ?? {},
        occurredAt: new Date(),
      });
    } catch (err) {
      console.error('[EventsRecorder] Failed to record event:', err);
      return null;
    }
  }

  async listEvents(
    pagination: PaginationOptions,
    filters: {
      eventType?: string;
      employeeId?: string;
      projectId?: string;
      departmentId?: string;
      dateFrom?: string;
      dateTo?: string;
    } = {}
  ) {
    const query: Record<string, unknown> = {};
    if (filters.eventType) query.eventType = filters.eventType;
    if (filters.employeeId) query.relatedEmployeeId = new Types.ObjectId(filters.employeeId);
    if (filters.projectId) query.relatedProjectId = new Types.ObjectId(filters.projectId);
    if (filters.departmentId) query.departmentId = new Types.ObjectId(filters.departmentId);

    if (filters.dateFrom || filters.dateTo) {
      const range: Record<string, Date> = {};
      if (filters.dateFrom) range.$gte = new Date(filters.dateFrom);
      if (filters.dateTo) range.$lte = new Date(filters.dateTo);
      query.occurredAt = range;
    }
    if (pagination.search) {
      const rx = escapeRegex(pagination.search);
      query.$or = [
        { eventId: { $regex: rx, $options: 'i' } },
        { description: { $regex: rx, $options: 'i' } },
      ];
    }

    const skip = (pagination.page - 1) * pagination.limit;
    const [items, totalItems] = await Promise.all([
      OrganizationalEvent.find(query)
        .populate('actorUserId', 'firstName lastName email')
        .populate('relatedEmployeeId', 'firstName lastName employeeCode')
        .populate('relatedProjectId', 'name code')
        .populate('departmentId', 'name code')
        .sort({ occurredAt: -1 })
        .skip(skip)
        .limit(pagination.limit)
        .lean(),
      OrganizationalEvent.countDocuments(query),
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
}

export const eventsRecorderService = new EventsRecorderService();
