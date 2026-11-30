import { Request, Response } from 'express';
import { notificationService } from '../services/notification.service.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { parsePaginationQuery } from '../utils/pagination.js';

export const listMyNotifications = asyncHandler(
  async (req: Request, res: Response) => {
    const pagination = parsePaginationQuery(
      req.query as Record<string, unknown>,
      ['createdAt', 'isRead'],
      'createdAt'
    );
    const unreadOnly = req.query.unreadOnly === 'true';
    const type = typeof req.query.type === 'string' ? req.query.type : undefined;
    const result = await notificationService.listForUser(
      req.user!.userId,
      pagination,
      unreadOnly,
      type
    );
    res.status(200).json(ApiResponse.paginated(result, 'Notifications fetched'));
  }
);

export const getUnreadNotificationCount = asyncHandler(
  async (req: Request, res: Response) => {
    const unreadCount = await notificationService.getUnreadCount(req.user!.userId);
    res
      .status(200)
      .json(ApiResponse.success({ unreadCount }, 'Unread count fetched'));
  }
);

export const markNotificationRead = asyncHandler(
  async (req: Request, res: Response) => {
    const updated = await notificationService.markAsRead(
      req.params.id as string,
      req.user!.userId
    );
    res.status(200).json(ApiResponse.success(updated, 'Notification marked as read'));
  }
);

export const markAllNotificationsRead = asyncHandler(
  async (req: Request, res: Response) => {
    const result = await notificationService.markAllAsRead(req.user!.userId);
    res
      .status(200)
      .json(ApiResponse.success(result, 'All notifications marked as read'));
  }
);
