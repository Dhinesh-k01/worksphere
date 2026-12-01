import { Request, Response } from 'express';
import { PERMISSIONS } from '../config/permissions.js';
import { reminderService } from '../services/reminder.service.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const listMyReminders = asyncHandler(async (req: Request, res: Response) => {
  const result = await reminderService.listForUser(req.user!.userId, req.query);
  res.status(200).json(ApiResponse.paginated(result, 'Reminders retrieved'));
});

export const createReminder = asyncHandler(async (req: Request, res: Response) => {
  const canAssignOthers = req.user!.permissions.includes(PERMISSIONS.REMINDER_MANAGE);
  const created = await reminderService.create(req.body, req.user!, canAssignOthers);
  res.status(201).json(ApiResponse.success(created, 'Reminder scheduled'));
});

export const snoozeReminder = asyncHandler(async (req: Request, res: Response) => {
  const updated = await reminderService.snooze(String(req.params.id), req.body.minutes, req.user!);
  res.status(200).json(ApiResponse.success(updated, 'Reminder snoozed'));
});

export const cancelReminder = asyncHandler(async (req: Request, res: Response) => {
  const updated = await reminderService.cancel(String(req.params.id), req.user!);
  res.status(200).json(ApiResponse.success(updated, 'Reminder cancelled'));
});

export const getNotificationPreferences = asyncHandler(async (req: Request, res: Response) => {
  const pref = await reminderService.getPreferences(req.user!.userId);
  res.status(200).json(ApiResponse.success(pref, 'Notification preferences retrieved'));
});

export const updateNotificationPreferences = asyncHandler(async (req: Request, res: Response) => {
  const pref = await reminderService.updatePreferences(req.user!.userId, req.body);
  res.status(200).json(ApiResponse.success(pref, 'Notification preferences updated'));
});
