import { Request, Response } from 'express';
import { taskService } from '../services/task.service.js';
import { taskStatusService } from '../services/taskStatus.service.js';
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
  const result = await taskService.listTasks(req.user!, pagination, {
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
  const task = await taskService.getTaskById(req.user!, req.params.id as string);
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
    req.user!,
    getMeta(req)
  );
  res.status(200).json(ApiResponse.success(task, 'Task updated successfully'));
});

export const updateTaskStatus = asyncHandler(async (req: Request, res: Response) => {
  const result = await taskStatusService.transition(
    {
      taskId: req.params.id as string,
      toStatus: req.body.status,
      reason: req.body.reason,
      expectedStatus: req.body.expectedStatus,
    },
    req.user!,
    getMeta(req)
  );
  res.status(200).json(ApiResponse.success(result.task, 'Task status updated'));
});

export const getTaskStatusHistory = asyncHandler(async (req: Request, res: Response) => {
  const history = await taskStatusService.getHistory(req.user!, req.params.id as string);
  res.status(200).json(ApiResponse.success(history, 'Task status history fetched'));
});

export const getTaskAllowedTransitions = asyncHandler(async (req: Request, res: Response) => {
  const result = await taskStatusService.getAllowedTransitions(
    req.user!,
    req.params.id as string
  );
  res.status(200).json(ApiResponse.success(result, 'Allowed transitions fetched'));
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

export const getTaskAssignmentHistory = asyncHandler(async (req: Request, res: Response) => {
  const history = await taskService.getAssignmentHistory(req.user!, req.params.id as string);
  res.status(200).json(ApiResponse.success(history, 'Task assignment history fetched'));
});

export const addTaskCollaborator = asyncHandler(async (req: Request, res: Response) => {
  const task = await taskService.addCollaborator(
    req.params.id as string,
    req.body.employeeId,
    req.user!,
    getMeta(req),
    req.body.reason
  );
  res.status(200).json(ApiResponse.success(task, 'Collaborator added to task'));
});

export const removeTaskCollaborator = asyncHandler(async (req: Request, res: Response) => {
  const task = await taskService.removeCollaborator(
    req.params.id as string,
    req.params.employeeId as string,
    req.user!,
    getMeta(req)
  );
  res.status(200).json(ApiResponse.success(task, 'Collaborator removed from task'));
});
