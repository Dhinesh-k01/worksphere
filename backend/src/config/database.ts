import dns from 'node:dns';
import mongoose from 'mongoose';
import { env } from './env.js';

const MAX_POOL_SIZE = 20;
const MIN_POOL_SIZE = 5;

export type DatabaseHealthState = 'connected' | 'connecting' | 'disconnected' | 'disconnecting';

const READY_STATE_MAP: Record<number, DatabaseHealthState> = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

export const getDatabaseState = (): DatabaseHealthState => {
  return READY_STATE_MAP[mongoose.connection.readyState] ?? 'disconnected';
};

export const connectDatabase = async (): Promise<void> => {
  if (!env.mongodbUri) {
    throw new Error('MONGODB_URI is not defined in environment variables.');
  }

  // On some Windows/local networks, Node's c-ares SRV lookup hits a local stub that refuses SRV queries.
  if (env.mongodbUri.startsWith('mongodb+srv://')) {
    const currentServers = dns.getServers();
    if (
      currentServers.length === 0 ||
      currentServers.every((s) => s === '127.0.0.1' || s === '::1')
    ) {
      dns.setServers(['8.8.8.8', '1.1.1.1']);
    }
  }

  mongoose.set('strictQuery', true);

  await mongoose.connect(env.mongodbUri, {
    dbName: env.mongoDbName,
    maxPoolSize: MAX_POOL_SIZE,
    minPoolSize: MIN_POOL_SIZE,
    serverSelectionTimeoutMS: 5000,
    socketTimeoutMS: 45000,
  });

  console.log(
    `[MongoDB] Connected to database "${mongoose.connection.name}" (pool max=${MAX_POOL_SIZE}, min=${MIN_POOL_SIZE})`
  );
};

export const disconnectDatabase = async (): Promise<void> => {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.connection.close();
    console.log('[MongoDB] Connection closed gracefully.');
  }
};
