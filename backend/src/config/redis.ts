import { Redis } from 'ioredis';
import { env } from './env.js';

export type RedisHealthState = 'connected' | 'disabled' | 'disconnected';

let redisClient: Redis | null = null;
let redisConnected = false;

export const getRedisClient = (): Redis | null => redisClient;

export const getRedisHealthState = (): RedisHealthState => {
  if (!env.redisUrl) return 'disabled';
  return redisConnected ? 'connected' : 'disconnected';
};

export const connectRedis = async (): Promise<void> => {
  if (!env.redisUrl) {
    console.log('[Redis] REDIS_URL not configured — running without Redis cache.');
    return;
  }

  const client = new Redis(env.redisUrl, {
    lazyConnect: true,
    maxRetriesPerRequest: 1,
    enableOfflineQueue: false,
    retryStrategy: (times: number) => {
      if (times > 3) return null;
      return Math.min(times * 200, 1000);
    },
  });

  client.on('ready', () => {
    redisConnected = true;
    console.log('[Redis] Connected and ready.');
  });

  client.on('close', () => {
    redisConnected = false;
  });

  client.on('error', (err: Error) => {
    redisConnected = false;
    console.warn(`[Redis] Unavailable (${err.message}) — falling back to MongoDB.`);
  });

  redisClient = client;

  try {
    await client.connect();
  } catch (err) {
    redisConnected = false;
    const msg = err instanceof Error ? err.message : 'Connection failed';
    console.warn(`[Redis] Initial connection failed (${msg}) — continuing without cache.`);
  }
};

export const disconnectRedis = async (): Promise<void> => {
  if (redisClient) {
    try {
      await redisClient.quit();
    } catch {
      redisClient.disconnect();
    }
    redisClient = null;
    redisConnected = false;
    console.log('[Redis] Connection closed gracefully.');
  }
};
