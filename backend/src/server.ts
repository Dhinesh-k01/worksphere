import http from 'http';
import app from './app.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import { env } from './config/env.js';
import { connectRedis, disconnectRedis } from './config/redis.js';
import { closeQueues } from './jobs/queues.js';
import { flushInProcessJobs } from './jobs/dispatcher.js';
import { closeWorkers, startWorkers } from './jobs/workers.js';
import { syncPermissionsAndSuperAdmin } from './services/rbacSync.service.js';
import { startScheduler, stopScheduler } from './services/scheduler.service.js';
import { closeSocketServer, initSocketServer } from './sockets/socket.js';

let server: http.Server | undefined;

const startServer = async () => {
  try {
    await connectDatabase();
    await syncPermissionsAndSuperAdmin();
    await connectRedis();
    startWorkers();

    server = http.createServer(app);
    initSocketServer(server);

    await startScheduler();

    server.listen(env.port, () => {
      console.log(
        `[${env.appName}] Server running in ${env.nodeEnv} mode on http://localhost:${env.port}`
      );
    });
  } catch (error) {
    console.error('[Server] Failed to start:', error);
    process.exit(1);
  }
};

const shutdown = async (signal: string) => {
  console.log(`\nReceived ${signal}. Shutting down gracefully...`);
  stopScheduler();
  await flushInProcessJobs(10_000);
  if (server) {
    await closeSocketServer();
    server.close(async () => {
      console.log('HTTP server closed.');
      await Promise.all([
        closeWorkers(),
        closeQueues(),
        disconnectDatabase(),
        disconnectRedis(),
      ]);
      process.exit(0);
    });
  } else {
    await Promise.all([
      closeWorkers(),
      closeQueues(),
      disconnectDatabase(),
      disconnectRedis(),
    ]);
    process.exit(0);
  }
};

process.on('SIGINT', () => {
  void shutdown('SIGINT');
});
process.on('SIGTERM', () => {
  void shutdown('SIGTERM');
});

void startServer();
