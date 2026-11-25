import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import {
	cacheControl,
	DYNAMIC_TTL,
	STATIC_TTL,
} from "@/api/middleware/cache-control";

describe("cacheControl middleware", () => {
	const app = new Hono();
	app.get("/static", cacheControl(STATIC_TTL), (c) => c.json({ ok: true }));
	app.get("/dynamic", cacheControl(DYNAMIC_TTL), (c) => c.json({ ok: true }));
	app.get("/missing", cacheControl(STATIC_TTL), (c) =>
		c.json({ error: "nope" }, 404),
	);

	it("sets s-maxage and stale-while-revalidate for static data", async () => {
		const res = await app.request("/static");
		expect(res.headers.get("Cache-Control")).toBe(
			"public, s-maxage=3600, stale-while-revalidate=3600",
		);
	});

	it("uses a shorter TTL for dynamic data", async () => {
		const res = await app.request("/dynamic");
		expect(res.headers.get("Cache-Control")).toBe(
			"public, s-maxage=300, stale-while-revalidate=300",
		);
	});

	it("does not cache non-200 responses", async () => {
		const res = await app.request("/missing");
		expect(res.status).toBe(404);
		expect(res.headers.get("Cache-Control")).toBeNull();
	});
});
