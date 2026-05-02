import { Redis } from "@upstash/redis";

const upstashUrl = process.env.UPSTASH_REDIS_REST_URL ?? "";
const upstashToken = process.env.UPSTASH_REDIS_REST_TOKEN ?? "";

export const redis = new Redis({
  url: upstashUrl,
  token: upstashToken,
});

/** Check if Redis is properly configured */
export function isRedisConfigured(): boolean {
  return upstashUrl !== "" && upstashToken !== "";
}

/**
 * Invalidate all cached keys for a given resource.
 *
 * Uses a Redis SET (cache:{resource}) that tracks all cache keys
 * created for that resource. This avoids the KEYS command which
 * is unavailable on Upstash free tier.
 *
 * @example
 *   // Invalidate all league cache entries
 *   await invalidateCache("leagues");
 *
 *   // Invalidate all team cache entries
 *   await invalidateCache("teams");
 */
export async function invalidateCache(resource: string): Promise<void> {
  const setKey = `cache:${resource}`;

  try {
    const keys = await redis.smembers<string[]>(setKey);

    if (keys.length === 0) return;

    // Delete all tracked cache keys
    await redis.del(...keys);

    // Delete the tracking SET itself
    await redis.del(setKey);
  } catch {
    // Redis unavailable — invalidation is best-effort
  }
}
