import { emailService } from '../services/email.service.js';
import { eodService } from '../services/eod.service.js';
import {
  EmailJobPayload,
  enqueueEmailJob,
  enqueueEodReport,
  isQueueAvailable,
} from './queues.js';

/**
 * Dispatches background work. With REDIS_URL configured the work goes to
 * BullMQ (retries with exponential backoff, survives restarts). Without Redis
 * it runs in-process with bounded retries; the scheduler's recovery sweep
 * re-dispatches anything left queued/failed after a restart, so no report is
 * lost either way. The checkout API never waits for this work.
 */

const inFlight = new Set<Promise<void>>();
const MAX_IN_PROCESS_ATTEMPTS = 3;

const sleep = (ms: number) =>
  new Promise<void>((resolve) => {
    const t = setTimeout(resolve, ms);
    t.unref?.();
  });

const runInProcess = (reportId: string) => {
  const run = (async () => {
    for (let attempt = 1; attempt <= MAX_IN_PROCESS_ATTEMPTS; attempt++) {
      try {
        await eodService.process(reportId);
        return;
      } catch (err) {
        if (attempt === MAX_IN_PROCESS_ATTEMPTS) {
          console.error(`[EOD] Report ${reportId} failed after ${attempt} attempts:`, (err as Error).message);
          return;
        }
        await sleep(2000 * 2 ** (attempt - 1));
      }
    }
  })();
  inFlight.add(run);
  void run.finally(() => inFlight.delete(run));
};

export const dispatchEodReport = async (reportId: string, attempt = 0): Promise<void> => {
  if (isQueueAvailable()) {
    try {
      await enqueueEodReport(reportId, attempt);
      return;
    } catch (err) {
      console.warn('[EOD] Queue unavailable, processing in-process:', (err as Error).message);
    }
  }
  setImmediate(() => runInProcess(reportId));
};

export const dispatchEmailJob = async (
  payload: EmailJobPayload,
  idempotencyKey?: string
): Promise<void> => {
  if (isQueueAvailable()) {
    try {
      await enqueueEmailJob(payload, idempotencyKey);
      return;
    } catch (err) {
      console.warn('[Email] Queue unavailable, sending in-process:', (err as Error).message);
    }
  }

  const run = (async () => {
    if (!emailService.isConfigured()) return;
    for (let attempt = 1; attempt <= MAX_IN_PROCESS_ATTEMPTS; attempt++) {
      try {
        await emailService.send({
          to: payload.to,
          subject: payload.subject,
          text: payload.text,
          html: payload.html,
        });
        return;
      } catch (err) {
        if (attempt === MAX_IN_PROCESS_ATTEMPTS) {
          console.error(
            `[Email] Failed to send ${payload.kind} email after ${attempt} attempts:`,
            (err as Error).message
          );
          return;
        }
        await sleep(2000 * 2 ** (attempt - 1));
      }
    }
  })();

  inFlight.add(run);
  void run.finally(() => inFlight.delete(run));
};

/** Waits for in-process jobs (graceful shutdown and tests). */
export const flushInProcessJobs = async (timeoutMs = 30_000): Promise<void> => {
  const deadline = Date.now() + timeoutMs;
  // setImmediate scheduling means jobs may register slightly after dispatch.
  await new Promise((r) => setImmediate(r));
  while (inFlight.size > 0 && Date.now() < deadline) {
    await Promise.race([Promise.allSettled(Array.from(inFlight)), sleep(200)]);
  }
};
