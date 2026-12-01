import { ConnectionOptions, Job, Queue } from 'bullmq';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

export const QUEUE_NAMES = {
  BULK_IMPORT: 'ws-bulk-import',
  REPORTS: 'ws-reports',
  NOTIFICATIONS: 'ws-notifications',
  EOD: 'ws-eod-reports',
  SCHEDULER: 'ws-scheduler',
  EMAIL: 'ws-email',
} as const;

export const SCHEDULER_TICK_ID = 'ws-minute-tick';

export type QueueName = (typeof QUEUE_NAMES)[keyof typeof QUEUE_NAMES];

export const isQueueAvailable = (): boolean => Boolean(env.redisUrl);

export const getBullConnection = (): ConnectionOptions | null => {
  if (!env.redisUrl) return null;
  const parsed = new URL(env.redisUrl);
  return {
    host: parsed.hostname,
    port: Number(parsed.port) || 6379,
    password: parsed.password || undefined,
    username: parsed.username || undefined,
    tls: parsed.protocol === 'rediss:' ? {} : undefined,
    maxRetriesPerRequest: null,
  };
};

const queues = new Map<QueueName, Queue>();

const getOrCreateQueue = (name: QueueName): Queue => {
  const existing = queues.get(name);
  if (existing) return existing;

  const connection = getBullConnection();
  if (!connection) {
    throw new ApiError(
      503,
      'Background job processing requires REDIS_URL to be configured'
    );
  }

  const queue = new Queue(name, {
    connection,
    defaultJobOptions: {
      attempts: 3,
      backoff: { type: 'exponential', delay: 2000 },
      removeOnComplete: { count: 100 },
      removeOnFail: { count: 200 },
    },
  });

  queues.set(name, queue);
  return queue;
};

export interface BulkEmployeeRow {
  employeeCode: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  departmentId: string;
  designation: string;
  joiningDate: string;
}

export const enqueueBulkEmployeeImport = async (
  rows: BulkEmployeeRow[],
  actorUserId: string,
  idempotencyKey?: string
) => {
  const queue = getOrCreateQueue(QUEUE_NAMES.BULK_IMPORT);
  return queue.add(
    'bulk_employee_import',
    { rows, actorUserId },
    idempotencyKey ? { jobId: `bulk-emp-${idempotencyKey}` } : undefined
  );
};

export const enqueueReportGeneration = async (payload: {
  type: 'employees' | 'attendance' | 'leave' | 'projects' | 'tasks' | 'departments';
  year?: number;
  month?: number;
  requestedByUserId: string;
}) => {
  const queue = getOrCreateQueue(QUEUE_NAMES.REPORTS);
  return queue.add('report_generation', payload);
};

export const enqueueNotificationDelivery = async (payload: {
  recipientUserId: string;
  title: string;
  message: string;
  type: 'task_assigned' | 'task_deadline' | 'leave_approved' | 'leave_rejected' | 'project_assigned' | 'system';
  entityType?: string;
  entityId?: string;
}) => {
  const queue = getOrCreateQueue(QUEUE_NAMES.NOTIFICATIONS);
  return queue.add('notification_delivery', payload);
};

/**
 * EOD generation/delivery job. The attempt number is part of the job id so a
 * manual retry is not de-duplicated against the completed original.
 */
export const enqueueEodReport = async (reportId: string, attempt = 0) => {
  const queue = getOrCreateQueue(QUEUE_NAMES.EOD);
  return queue.add(
    'eod_generate',
    { reportId },
    {
      jobId: `eod-${reportId}-${attempt}`,
      attempts: 5,
      backoff: { type: 'exponential', delay: 5000 },
    }
  );
};

/**
 * Minute-level scheduler tick (idempotent). Each tick evaluates the configured
 * checkout reminder / EOD automation times in the organization timezone, so
 * configuration changes apply without re-registering cron jobs, and missed
 * runs after a restart are caught up on the next tick.
 */
export const ensureSchedulerTick = async () => {
  const queue = getOrCreateQueue(QUEUE_NAMES.SCHEDULER);
  return queue.upsertJobScheduler(
    SCHEDULER_TICK_ID,
    { every: 60_000 },
    {
      name: 'scheduler_tick',
      data: {},
      opts: { attempts: 1, removeOnComplete: { count: 50 }, removeOnFail: { count: 50 } },
    }
  );
};

export const getJobStatus = async (queueName: QueueName, jobId: string) => {
  const queue = getOrCreateQueue(queueName);
  const job: Job | undefined = await queue.getJob(jobId);
  if (!job) {
    throw new ApiError(404, 'Job not found');
  }

  const state = await job.getState();
  return {
    id: job.id,
    name: job.name,
    queue: queueName,
    state,
    progress: job.progress,
    attemptsMade: job.attemptsMade,
    failedReason: job.failedReason,
    returnvalue: job.returnvalue,
    timestamp: job.timestamp,
    finishedOn: job.finishedOn,
  };
};

export const getQueueMetrics = async () => {
  if (!env.redisUrl) {
    return { enabled: false, queues: [] };
  }

  const stats = await Promise.all(
    Object.values(QUEUE_NAMES).map(async (name) => {
      const q = getOrCreateQueue(name);
      const counts = await q.getJobCounts(
        'waiting',
        'active',
        'completed',
        'failed',
        'delayed'
      );
      return { name, counts };
    })
  );

  return { enabled: true, queues: stats };
};

export interface EmailJobPayload {
  kind: 'employee_invite' | 'client_invite' | 'password_reset' | 'invite_reminder';
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export const enqueueEmailJob = async (
  payload: EmailJobPayload,
  idempotencyKey?: string
) => {
  const queue = getOrCreateQueue(QUEUE_NAMES.EMAIL);
  return queue.add(
    payload.kind,
    payload,
    idempotencyKey ? { jobId: `email-${payload.kind}-${idempotencyKey}` } : undefined
  );
};

export const closeQueues = async (): Promise<void> => {
  await Promise.all(Array.from(queues.values()).map((q) => q.close()));
  queues.clear();
};
