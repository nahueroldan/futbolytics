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
	const { error } = await query("select 1");
	return c.json({ status: "ok", db: error ? "down" : "up" });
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
