import { Job, Worker } from 'bullmq';
import { Employee, Notification } from '../models/index.js';
import { cacheService } from '../services/cache.service.js';
import { emailService } from '../services/email.service.js';
import { eodService } from '../services/eod.service.js';
import { reportService } from '../services/report.service.js';
import { schedulerService } from '../services/scheduler.service.js';
import { BulkEmployeeRow, EmailJobPayload, getBullConnection, QUEUE_NAMES } from './queues.js';

const workers: Worker[] = [];

export const startWorkers = (): void => {
  const connection = getBullConnection();
  if (!connection) {
    console.log('[BullMQ] REDIS_URL not configured — background workers disabled.');
    return;
  }

  const bulkImportWorker = new Worker(
    QUEUE_NAMES.BULK_IMPORT,
    async (job: Job<{ rows: BulkEmployeeRow[]; actorUserId: string }>) => {
      const { rows } = job.data;
      let upserted = 0;

      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        await Employee.updateOne(
          { employeeCode: row.employeeCode.toUpperCase() },
          {
            $set: {
              firstName: row.firstName,
              lastName: row.lastName,
              email: row.email.toLowerCase(),
              phone: row.phone,
              departmentId: row.departmentId,
              designation: row.designation,
              joiningDate: new Date(row.joiningDate),
              employmentStatus: 'active',
            },
          },
          { upsert: true }
        );
        upserted += 1;
        await job.updateProgress(Math.round(((i + 1) / rows.length) * 100));
      }

      await cacheService.invalidatePattern('ws:dashboard:*');
      return { processed: upserted };
    },
    { connection, concurrency: 2 }
  );

  const reportWorker = new Worker(
    QUEUE_NAMES.REPORTS,
    async (
      job: Job<{
        type: 'employees' | 'attendance' | 'leave' | 'projects' | 'tasks' | 'departments';
        year?: number;
        month?: number;
        requestedByUserId: string;
      }>
    ) => {
      const { type, year, month, requestedByUserId } = job.data;
      const result = await reportService.exportCsv(type, { year, month });

      await Notification.create({
        recipientUserId: requestedByUserId,
        title: 'Report Ready',
        message: `Your ${type} report (${result.filename}) has been generated.`,
        type: 'system',
      });

      return { filename: result.filename, bytes: Buffer.byteLength(result.csv, 'utf8') };
    },
    { connection, concurrency: 2 }
  );

  const notificationWorker = new Worker(
    QUEUE_NAMES.NOTIFICATIONS,
    async (job: Job) => {
      const created = await Notification.create({
        ...job.data,
        isRead: false,
      });
      return { notificationId: String(created._id) };
    },
    { connection, concurrency: 5 }
  );

  const eodWorker = new Worker(
    QUEUE_NAMES.EOD,
    async (job: Job<{ reportId: string }>) => eodService.process(job.data.reportId),
    { connection, concurrency: 5 }
  );

  const schedulerWorker = new Worker(
    QUEUE_NAMES.SCHEDULER,
    async () => schedulerService.tick(),
    { connection, concurrency: 1 }
  );

  const emailWorker = new Worker(
    QUEUE_NAMES.EMAIL,
    async (job: Job<EmailJobPayload>) => {
      if (!emailService.isConfigured()) {
        return { skipped: true, reason: 'smtp_not_configured', kind: job.data.kind };
      }
      await emailService.send({
        to: job.data.to,
        subject: job.data.subject,
        text: job.data.text,
        html: job.data.html,
      });
      return { sent: true, kind: job.data.kind };
    },
    { connection, concurrency: 5 }
  );

  for (const w of [
    bulkImportWorker,
    reportWorker,
    notificationWorker,
    eodWorker,
    schedulerWorker,
    emailWorker,
  ]) {
    w.on('failed', (job, err) => {
      console.error(`[BullMQ] Job ${job?.id} failed:`, err.message);
    });
    workers.push(w);
  }

  console.log(`[BullMQ] Started ${workers.length} background workers.`);
};

export const closeWorkers = async (): Promise<void> => {
  await Promise.all(workers.map((w) => w.close()));
  workers.length = 0;
  console.log('[BullMQ] Workers closed gracefully.');
};
