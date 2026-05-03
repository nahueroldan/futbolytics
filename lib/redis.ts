import { Redis } from "@upstash/redis";

let _redis: Redis | null = null;

export function getRedis(): Redis {
  if (_redis) return _redis;

  const upstashUrl = process.env.UPSTASH_REDIS_REST_URL;
  const upstashToken = process.env.UPSTASH_REDIS_REST_TOKEN;

  if (!upstashUrl || !upstashToken) {
    throw new Error(
      "Missing Redis environment variables: UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN are required.",
    );
  }

  _redis = new Redis({ url: upstashUrl, token: upstashToken });
  return _redis;
}

// Backward compat Proxy
export const redis = new Proxy({} as Redis, {
  get(_target, prop) {
    const client = getRedis();
    return Reflect.get(client, prop);
  },
});

export function isRedisConfigured(): boolean {
  return !!process.env.UPSTASH_REDIS_REST_URL && !!process.env.UPSTASH_REDIS_REST_TOKEN;
}

export async function invalidateCache(resource: string): Promise<void> {
  const setKey = `cache:${resource}`;
  try {
    const keys = await redis.smembers<string[]>(setKey);
    if (keys.length === 0) return;
    await redis.del(...keys);
    await redis.del(setKey);
  } catch {
    // Redis unavailable — invalidation is best-effort
  }
}
