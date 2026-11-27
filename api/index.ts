import { createHash, timingSafeEqual } from "node:crypto";
import { Hono } from "hono";
import { revalidatePath } from "next/cache";
import { query } from "@/lib/db";

export const app = new Hono().basePath("/api");

/** Constant-time string comparison (hashes first so lengths always match). */
function safeEqual(a: string, b: string): boolean {
	const ha = createHash("sha256").update(a).digest();
	const hb = createHash("sha256").update(b).digest();
	return timingSafeEqual(ha, hb);
}

app.get("/health", async (c) => {
	// Cache corto en el CDN: un monitor frecuente no debe despertar Neon en cada ping.
	c.header("Cache-Control", "public, s-maxage=60");
	const { error } = await query("select 1");
	// 503 si la base esta caida: los monitores y el balanceador lo ven como fallo.
	return error
		? c.json({ status: "error", db: "down" }, 503)
		: c.json({ status: "ok", db: "up" });
});

app.post("/revalidate", (c) => {
	const expected = process.env.REVALIDATE_SECRET;
	const provided = c.req.header("x-revalidate-secret");
	if (!expected || !provided || !safeEqual(provided, expected)) {
		return c.json({ error: "unauthorized" }, 401);
	}
	revalidatePath("/", "layout");
	return c.json({ revalidated: true });
});

export type AppType = typeof app;
