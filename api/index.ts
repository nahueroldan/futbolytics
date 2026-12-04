import { createHash, timingSafeEqual } from "node:crypto";
import { Hono } from "hono";
import { revalidatePath, revalidateTag } from "next/cache";
import { query } from "@/lib/db";
import { parseRevalidateBody } from "@/lib/revalidate-tags";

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

/**
 * Invalida el cache. Sin body: todo el sitio (`revalidatePath('/', 'layout')`,
 * como siempre). Con `{ "tags": ["comp:ar/liga-profesional", "teams"] }`: solo
 * los tags de la whitelist (`lib/revalidate-tags.ts`) via `revalidateTag`; ese
 * tag esta en las lecturas de `lib/data` y, por eso, tambien en las paginas ISR
 * que las usan (ver "Cache de datos" en AGENTS.md).
 */
app.post("/revalidate", async (c) => {
	const expected = process.env.REVALIDATE_SECRET;
	const provided = c.req.header("x-revalidate-secret");
	if (!expected || !provided || !safeEqual(provided, expected)) {
		return c.json({ error: "unauthorized" }, 401);
	}
	const raw = await c.req.text();
	let body: unknown;
	if (raw.trim() !== "") {
		try {
			body = JSON.parse(raw);
		} catch {
			return c.json({ error: "invalid body" }, 400);
		}
	}
	const parsed = parseRevalidateBody(body);
	if (parsed.kind === "invalid") return c.json({ error: "invalid tags" }, 400);
	if (parsed.kind === "global") {
		revalidatePath("/", "layout");
		return c.json({ revalidated: true });
	}
	for (const tag of parsed.tags) revalidateTag(tag);
	return c.json({
		revalidated: true,
		tags: parsed.tags,
		ignored: parsed.ignored,
	});
});

export type AppType = typeof app;
