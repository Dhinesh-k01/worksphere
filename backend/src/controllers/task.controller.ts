import { Request, Response } from 'express';
import { taskService } from '../services/task.service.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { parsePaginationQuery } from '../utils/pagination.js';

const getMeta = (req: Request) => ({
  ipAddress: req.ip,
  userAgent: req.get('user-agent'),
});

export const listTasks = asyncHandler(async (req: Request, res: Response) => {
  const pagination = parsePaginationQuery(
    req.query as Record<string, unknown>,
    ['title', 'priority', 'status', 'dueDate', 'createdAt'],
    'createdAt'
  );
  const query = req.query as Record<string, string | undefined>;
  const result = await taskService.listTasks(pagination, {
    projectId: query.projectId,
    assigneeId: query.assigneeId,
    status: query.status,
    priority: query.priority,
    overdue: query.overdue === 'true',
    dueDateFrom: query.dueDateFrom,
    dueDateTo: query.dueDateTo,
  });
  res.status(200).json(ApiResponse.paginated(result, 'Tasks fetched'));
});

export const getTaskById = asyncHandler(async (req: Request, res: Response) => {
  const task = await taskService.getTaskById(req.params.id as string);
  res.status(200).json(ApiResponse.success(task, 'Task details fetched'));
});

export const createTask = asyncHandler(async (req: Request, res: Response) => {
  const task = await taskService.createTask(req.body, req.user!, getMeta(req));
  res.status(201).json(ApiResponse.success(task, 'Task created successfully'));
});

export const updateTask = asyncHandler(async (req: Request, res: Response) => {
  const task = await taskService.updateTask(
    req.params.id as string,
    req.body,
    req.user!.userId,
    getMeta(req)
  );
  res.status(200).json(ApiResponse.success(task, 'Task updated successfully'));
});

export const updateTaskStatus = asyncHandler(async (req: Request, res: Response) => {
  const task = await taskService.updateTask(
    req.params.id as string,
    { status: req.body.status },
    req.user!.userId,
    getMeta(req)
  );
  res.status(200).json(ApiResponse.success(task, 'Task status updated'));
});

export const addTaskComment = asyncHandler(async (req: Request, res: Response) => {
  const comment = await taskService.addComment(
    req.params.id as string,
    req.body.content,
    req.user!,
    getMeta(req)
  );
  res.status(201).json(ApiResponse.success(comment, 'Comment added'));
});

export const addTaskAttachment = asyncHandler(async (req: Request, res: Response) => {
  const attachment = await taskService.addAttachment(
    req.params.id as string,
    req.body,
    req.user!,
    getMeta(req)
  );
  res.status(201).json(ApiResponse.success(attachment, 'Attachment added'));
});
