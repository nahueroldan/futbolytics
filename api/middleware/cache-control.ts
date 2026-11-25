import type { MiddlewareHandler } from "hono";

/** Seconds for data that rarely changes (leagues, teams, squads). */
export const STATIC_TTL = 3600;
/** Seconds for data that changes during match days (fixtures, standings). */
export const DYNAMIC_TTL = 300;

/**
 * Adds an HTTP `Cache-Control` header to successful GET responses so the
 * CDN / browser cache them (`s-maxage` + `stale-while-revalidate`).
 */
export function cacheControl(seconds: number): MiddlewareHandler {
	const value = `public, s-maxage=${seconds}, stale-while-revalidate=${seconds}`;
	return async (c, next) => {
		await next();
		if (c.req.method === "GET" && c.res.status === 200) {
			c.header("Cache-Control", value);
		}
	};
}
