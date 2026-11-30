import { getRedisClient, getRedisHealthState } from '../config/redis.js';

export class CacheService {
  private hits = 0;
  private misses = 0;
  private errors = 0;

  getStats() {
    return {
      hits: this.hits,
      misses: this.misses,
      errors: this.errors,
    };
  }

  async getOrSet<T>(
    key: string,
    ttlSeconds: number,
    fetcher: () => Promise<T>
  ): Promise<{ value: T; cacheHit: boolean }> {
    const client = getRedisClient();
    const canUseRedis = client && getRedisHealthState() === 'connected';

    if (canUseRedis) {
      try {
        const cached = await client.get(key);
        if (cached !== null) {
          this.hits += 1;
          return { value: JSON.parse(cached) as T, cacheHit: true };
        }
      } catch {
        this.errors += 1;
      }
    }

    this.misses += 1;
    const fresh = await fetcher();

    if (canUseRedis) {
      try {
        await client.set(key, JSON.stringify(fresh), 'EX', ttlSeconds);
      } catch {
        this.errors += 1;
      }
    }

    return { value: fresh, cacheHit: false };
  }

  async invalidateKey(key: string): Promise<void> {
    const client = getRedisClient();
    if (!client || getRedisHealthState() !== 'connected') return;
    try {
      await client.del(key);
    } catch {
      this.errors += 1;
    }
  }

  async invalidatePattern(pattern: string): Promise<void> {
    const client = getRedisClient();
    if (!client || getRedisHealthState() !== 'connected') return;
    try {
      let cursor = '0';
      do {
        const [nextCursor, keys] = await client.scan(
          cursor,
          'MATCH',
          pattern,
          'COUNT',
          100
        );
        cursor = nextCursor;
        if (keys.length > 0) {
          await client.del(...keys);
        }
      } while (cursor !== '0');
    } catch {
      this.errors += 1;
    }
  }
}

export const cacheService = new CacheService();
