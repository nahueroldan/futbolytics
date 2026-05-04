import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { parsePagination, resolveLocale } from "@/api/modules/shared/helpers";

// For resolveLocale we need a different setup since it returns a string directly
function makeLocaleContext(url: string, headers?: Record<string, string>) {
	const app = new Hono();
	let locale = "";

	app.get("*", (c) => {
		locale = resolveLocale(c);
		return c.text(locale);
	});

	return {
		request: async () => {
			await app.request(url, { headers });
			return locale;
		},
	};
}

describe("resolveLocale", () => {
	it("returns locale from query parameter", async () => {
		const ctx = makeLocaleContext("/api/leagues?locale=pt");
		const locale = await ctx.request();
		expect(locale).toBe("pt");
	});

	it("returns primary language from Accept-Language header", async () => {
		const ctx = makeLocaleContext("/api/leagues", {
			"Accept-Language": "fr-CH, fr;q=0.9, en;q=0.8",
		});
		const locale = await ctx.request();
		expect(locale).toBe("fr");
	});

	it("query parameter takes priority over Accept-Language", async () => {
		const ctx = makeLocaleContext("/api/leagues?locale=de", {
			"Accept-Language": "fr-CH, fr;q=0.9",
		});
		const locale = await ctx.request();
		expect(locale).toBe("de");
	});

	it("falls back to 'es' when no locale or header provided", async () => {
		const ctx = makeLocaleContext("/api/leagues");
		const locale = await ctx.request();
		expect(locale).toBe("es");
	});

	it("handles Accept-Language without region subtag", async () => {
		const ctx = makeLocaleContext("/api/leagues", {
			"Accept-Language": "en",
		});
		const locale = await ctx.request();
		expect(locale).toBe("en");
	});
});

async function capturePagination(
	url: string,
): Promise<{ page: number; perPage: number }> {
	const app = new Hono();
	let result: { page: number; perPage: number } | null = null;

	app.get("*", (c) => {
		result = parsePagination(c);
		return c.text("ok");
	});

	await app.request(url);
	// result is always set after request — callback runs synchronously
	return result!; // reason: handler always assigns before responding
}

describe("parsePagination", () => {
	it("returns defaults (page=1, perPage=20) when no query params", async () => {
		const result = await capturePagination("/test");
		expect(result).toEqual({ page: 1, perPage: 20 });
	});

	it("parses custom page and per_page", async () => {
		const result = await capturePagination("/test?page=3&per_page=50");
		expect(result).toEqual({ page: 3, perPage: 50 });
	});

	it("clamps page to minimum 1", async () => {
		const result = await capturePagination("/test?page=-5");
		expect(result.page).toBe(1);
	});

	it("clamps per_page to maximum 100", async () => {
		const result = await capturePagination("/test?per_page=500");
		expect(result.perPage).toBe(100);
	});

	it("clamps per_page to minimum 1", async () => {
		const result = await capturePagination("/test?per_page=0");
		expect(result.perPage).toBe(1);
	});

	it("handles NaN page (parseInt returns NaN → Math.max propagates NaN)", async () => {
		const result = await capturePagination("/test?page=abc");
		expect(result.page).toBeNaN();
		expect(result.perPage).toBe(20);
	});
});
