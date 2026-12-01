import { Request, Response } from 'express';
import { MeetingStatus, MeetingType } from '../models/Meeting.model.js';
import { eventsRecorderService } from '../services/eventsRecorder.service.js';
import { meetingService } from '../services/meeting.service.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { parsePaginationQuery } from '../utils/pagination.js';

const getMeta = (req: Request) => ({
  ipAddress: req.ip,
  userAgent: req.get('user-agent'),
});

export const listMeetings = asyncHandler(async (req: Request, res: Response) => {
  const pagination = parsePaginationQuery(
    req.query as Record<string, unknown>,
    ['startTime', 'status', 'meetingType', 'createdAt'],
    'startTime'
  );
  const q = req.query as Record<string, string | undefined>;
  const result = await meetingService.listMeetings(pagination, {
    status: q.status as MeetingStatus | undefined,
    meetingType: q.meetingType as MeetingType | undefined,
    projectId: q.projectId,
    clientId: q.clientId,
  });
  res.status(200).json(ApiResponse.paginated(result, 'Meetings fetched'));
});

export const getMeetingById = asyncHandler(async (req: Request, res: Response) => {
  const meeting = await meetingService.getMeetingById(req.params.id as string);
  res.status(200).json(ApiResponse.success(meeting, 'Meeting details fetched'));
});

export const createMeeting = asyncHandler(async (req: Request, res: Response) => {
  const meeting = await meetingService.createMeeting(req.body, req.user!, getMeta(req));
  res.status(201).json(ApiResponse.success(meeting, 'Meeting scheduled successfully'));
});

export const updateMeeting = asyncHandler(async (req: Request, res: Response) => {
  const meeting = await meetingService.updateMeeting(
    req.params.id as string,
    req.body,
    req.user!,
    getMeta(req)
  );
  res.status(200).json(ApiResponse.success(meeting, 'Meeting updated successfully'));
});

export const addMeetingActionItem = asyncHandler(async (req: Request, res: Response) => {
  const meeting = await meetingService.addActionItem(req.params.id as string, req.body, req.user!);
  res.status(201).json(ApiResponse.success(meeting, 'Action item added'));
});

export const updateMeetingActionItem = asyncHandler(async (req: Request, res: Response) => {
  const meeting = await meetingService.updateActionItemStatus(
    req.params.id as string,
    req.params.itemId as string,
    req.body,
    req.user!
  );
  res.status(200).json(ApiResponse.success(meeting, 'Action item updated'));
});

export const listOrganizationalEvents = asyncHandler(async (req: Request, res: Response) => {
  const pagination = parsePaginationQuery(
    req.query as Record<string, unknown>,
    ['occurredAt', 'eventType'],
    'occurredAt'
  );
  const q = req.query as Record<string, string | undefined>;
  const result = await eventsRecorderService.listEvents(pagination, {
    eventType: q.eventType,
    employeeId: q.employeeId,
    projectId: q.projectId,
    departmentId: q.departmentId,
    dateFrom: q.dateFrom,
    dateTo: q.dateTo,
  });
  res.status(200).json(ApiResponse.paginated(result, 'Organizational events fetched'));
});
