import { Request, Response } from 'express';
import {
  enqueueBulkEmployeeImport,
  enqueueReportGeneration,
  getJobStatus,
  getQueueMetrics,
  QUEUE_NAMES,
  QueueName,
} from '../jobs/queues.js';
import { ApiError } from '../utils/ApiError.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const triggerBulkEmployeeImport = asyncHandler(
  async (req: Request, res: Response) => {
    const job = await enqueueBulkEmployeeImport(
      req.body.rows,
      req.user!.userId,
      req.body.idempotencyKey
    );
    res.status(202).json(
      ApiResponse.success(
        { jobId: job.id, queue: QUEUE_NAMES.BULK_IMPORT },
        'Bulk employee import job queued'
      )
    );
  }
);

export const triggerReportGeneration = asyncHandler(
  async (req: Request, res: Response) => {
    const job = await enqueueReportGeneration({
      ...req.body,
      requestedByUserId: req.user!.userId,
    });
    res.status(202).json(
      ApiResponse.success(
        { jobId: job.id, queue: QUEUE_NAMES.REPORTS },
        'Report generation job queued'
      )
    );
  }
);

export const getJobDetails = asyncHandler(async (req: Request, res: Response) => {
  const queueName = req.params.queueName as QueueName;
  if (!Object.values(QUEUE_NAMES).includes(queueName)) {
    throw new ApiError(400, 'Invalid queue name');
  }
  const status = await getJobStatus(queueName, req.params.jobId as string);
  res.status(200).json(ApiResponse.success(status, 'Job status fetched'));
});

export const listQueueStats = asyncHandler(async (_req: Request, res: Response) => {
  const stats = await getQueueMetrics();
  res.status(200).json(ApiResponse.success(stats, 'Queue statistics fetched'));
});
