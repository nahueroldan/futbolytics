import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Mock redis before importing cache middleware
vi.mock("@/lib/redis", () => {
	const mockRedis = {
		get: vi.fn(),
		set: vi.fn(),
		sadd: vi.fn(),
	};
	return { redis: mockRedis };
});

import { cacheMiddleware } from "@/api/middleware/cache";
import { redis } from "@/lib/redis";

// Access the mocked redis methods
const mockRedisGet = vi.mocked(redis.get);
const mockRedisSet = vi.mocked(redis.set);
const mockRedisSadd = vi.mocked(redis.sadd);

function createApp() {
	const app = new Hono();
	app.use("*", cacheMiddleware);
	app.get("/api/leagues", (c) =>
		c.json({ data: [{ id: "l1", slug: "la-liga" }] }),
	);
	app.get("/api/teams", (c) => c.json({ data: [] }));
	app.get("/api/live/matches", (c) => c.json({ data: [] }));
	app.get("/api/unlisted", (c) => c.json({ data: [] }));
	app.post("/api/leagues", (c) => c.json({ created: true }));
	return app;
}

describe("cacheMiddleware", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it("returns cached response with X-Cache HIT headers", async () => {
		mockRedisGet.mockResolvedValue('{"data":[{"id":"l1"}]}');

		const res = await createApp().request("/api/leagues");

		expect(res.status).toBe(200);
		expect(res.headers.get("X-Cache")).toBe("HIT");
		expect(res.headers.get("X-Cache-TTL")).toBe("3600");
		expect(res.headers.get("Cache-Control")).toContain("s-maxage=3600");
	});

	it("caches on MISS and adds cache headers", async () => {
		mockRedisGet.mockResolvedValue(null);
		mockRedisSet.mockResolvedValue("OK");
		mockRedisSadd.mockResolvedValue(1);

		const res = await createApp().request("/api/teams");

		expect(res.status).toBe(200);
		expect(res.headers.get("X-Cache")).toBe("MISS");
		expect(res.headers.get("X-Cache-TTL")).toBe("3600");
		expect(mockRedisSet).toHaveBeenCalledWith(
			expect.stringContaining("futbolytics:GET:/api/teams"),
			expect.any(String),
			{ ex: 3600 },
		);
		expect(mockRedisSadd).toHaveBeenCalledWith(
			"cache:teams",
			expect.any(String),
		);
	});

	it("uses 30s TTL for /api/live routes", async () => {
		mockRedisGet.mockResolvedValue(null);
		mockRedisSet.mockResolvedValue("OK");
		mockRedisSadd.mockResolvedValue(1);

		const res = await createApp().request("/api/live/matches");

		expect(res.status).toBe(200);
		expect(res.headers.get("X-Cache-TTL")).toBe("30");
		expect(mockRedisSet).toHaveBeenCalledWith(
			expect.any(String),
			expect.any(String),
			{ ex: 30 },
		);
	});

	it("skips cache for non-cacheable routes (passes through)", async () => {
		const res = await createApp().request("/api/unlisted");

		expect(res.status).toBe(200);
		expect(res.headers.get("X-Cache")).toBeNull();
		expect(mockRedisGet).not.toHaveBeenCalled();
	});

	it("skips cache for non-GET requests", async () => {
		const res = await createApp().request("/api/leagues", { method: "POST" });

		expect(res.status).toBe(200);
		expect(res.headers.get("X-Cache")).toBeNull();
		expect(mockRedisGet).not.toHaveBeenCalled();
	});

	it("degrades gracefully when redis.get throws", async () => {
		mockRedisGet.mockRejectedValue(new Error("Redis unavailable"));
		mockRedisSet.mockResolvedValue("OK");
		mockRedisSadd.mockResolvedValue(1);

		const res = await createApp().request("/api/leagues");

		// Should still return the response from the handler
		expect(res.status).toBe(200);
	});

	it("degrades gracefully when redis.set throws on MISS", async () => {
		mockRedisGet.mockResolvedValue(null);
		mockRedisSet.mockRejectedValue(new Error("Redis write failed"));
		mockRedisSadd.mockResolvedValue(1);

		const res = await createApp().request("/api/leagues");

		expect(res.status).toBe(200);
		// Response should still go through
	});

	it("includes locale in cache key", async () => {
		mockRedisGet.mockResolvedValue(null);
		mockRedisSet.mockResolvedValue("OK");
		mockRedisSadd.mockResolvedValue(1);

		await createApp().request("/api/leagues?locale=en");

		const cacheKey = mockRedisGet.mock.calls[0]?.[0] as string;
		expect(cacheKey).toContain(":en:");
	});

	it("does not cache non-200 responses", async () => {
		const errorApp = new Hono();
		errorApp.use("*", cacheMiddleware);
		errorApp.get("/api/leagues", (c) => c.json({ error: "fail" }, 500));

		mockRedisGet.mockResolvedValue(null);

		const res = await errorApp.request("/api/leagues");

		expect(res.status).toBe(500);
		expect(mockRedisSet).not.toHaveBeenCalled();
	});
});
