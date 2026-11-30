import os from 'node:os';
import { Request, Response } from 'express';
import { getDatabaseState } from '../config/database.js';
import { env } from '../config/env.js';
import { getRedisHealthState } from '../config/redis.js';
import { cacheService } from '../services/cache.service.js';
import { ApiResponse } from '../utils/ApiResponse.js';

export const getHealthStatus = (_req: Request, res: Response): void => {
  const dbState = getDatabaseState();
  const redisState = getRedisHealthState();
  const isHealthy = dbState === 'connected';

  res.status(isHealthy ? 200 : 503).json(
    ApiResponse.success(
      {
        service: env.appName,
        instance: os.hostname(),
        status: isHealthy ? 'UP' : 'DEGRADED',
        environment: env.nodeEnv,
        uptimeSeconds: Math.floor(process.uptime()),
        version: '1.0.0',
        database: {
          status: dbState,
        },
        redis: {
          status: redisState,
          cacheStats: cacheService.getStats(),
        },
      },
      isHealthy ? 'Service is healthy' : 'Database connection is not ready'
    )
  );
};
