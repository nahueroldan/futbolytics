import type { Context, MiddlewareHandler } from "hono";
import { redis } from "@/lib/redis";

// ── TTL configuration by route prefix ────────────────────────────────────────

const TTL_CONFIG: Record<string, number> = {
  "/api/leagues": 3600,
  "/api/teams": 3600,
  "/api/live": 30,
};

// ── Helpers ──────────────────────────────────────────────────────────────────

/** Resolve locale the same way route handlers do */
function resolveLocale(c: Context): string {
  const queryLocale = c.req.query("locale");
  if (queryLocale) return queryLocale;

  const acceptLang = c.req.header("Accept-Language");
  if (acceptLang) {
    const primary = acceptLang.split(",")[0]?.split("-")[0];
    if (primary) return primary;
  }

  return "es";
}

/** Build sorted query-string excluding `locale` (already in key separately) */
function buildSortedQuery(c: Context): string {
  const params = new URLSearchParams(c.req.query());
  params.delete("locale");

  const entries = Array.from(params.entries());
  entries.sort(([a], [b]) => a.localeCompare(b));

  return entries.map(([k, v]) => `${k}=${v}`).join("&");
}

/** Generate cache key: futbolytics:{method}:{pathname}:{locale}:{query} */
function buildCacheKey(c: Context): string {
  const url = new URL(c.req.url);
  const pathname = url.pathname;
  const locale = resolveLocale(c);
  const query = buildSortedQuery(c);

  return `futbolytics:${c.req.method}:${pathname}:${locale}:${query}`;
}

/** Return TTL if path matches a cacheable prefix, null otherwise */
function getTTL(pathname: string): number | null {
  for (const [prefix, ttl] of Object.entries(TTL_CONFIG)) {
    if (pathname === prefix || pathname.startsWith(`${prefix}/`)) {
      return ttl;
    }
  }
  return null;
}

/** Extract resource name from path for SET-based invalidation tracking */
function getResourceName(pathname: string): string | null {
  // /api/leagues/... → leagues, /api/teams/... → teams, /api/live/... → live
  const segments = pathname.split("/").filter(Boolean);
  if (segments[0] === "api" && segments[1]) {
    return segments[1];
  }
  return null;
}

// ── Middleware ───────────────────────────────────────────────────────────────

export const cacheMiddleware: MiddlewareHandler = async (c, next) => {
  // Only cache GET requests
  if (c.req.method !== "GET") {
    return next();
  }

  const pathname = new URL(c.req.url).pathname;
  const ttl = getTTL(pathname);
  if (!ttl) return next(); // not a cacheable route

  const key = buildCacheKey(c);
  const resource = getResourceName(pathname);

  // ── Cache HIT ────────────────────────────────────────────────────────────
  try {
    const cached = await redis.get<string>(key);
    if (cached !== null) {
      return c.body(cached, 200, {
        "Content-Type": "application/json",
        "X-Cache": "HIT",
        "X-Cache-TTL": String(ttl),
        "Cache-Control": `public, s-maxage=${ttl}, stale-while-revalidate=86400`,
      });
    }
  } catch {
    // Redis unavailable — graceful degradation, pass through
  }

  // ── Cache MISS — run handler, then cache response ────────────────────────
  await next();

  // Only cache successful responses
  if (c.res.status !== 200) return;

  try {
    const cloned = c.res.clone();
    const body = await cloned.text();

    // Store in Redis with TTL
    await redis.set(key, body, { ex: ttl });

    // Track key in resource SET for invalidation
    if (resource) {
      await redis.sadd(`cache:${resource}`, key);
    }

    // Add cache headers to response
    const newHeaders = new Headers(c.res.headers);
    newHeaders.set("X-Cache", "MISS");
    newHeaders.set("X-Cache-TTL", String(ttl));
    newHeaders.set(
      "Cache-Control",
      `public, s-maxage=${ttl}, stale-while-revalidate=86400`,
    );

    c.res = new Response(c.res.body, {
      status: c.res.status,
      statusText: c.res.statusText,
      headers: newHeaders,
    });
  } catch {
    // Redis unavailable — response still goes through without cache headers
  }
};
