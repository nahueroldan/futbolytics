import type { Context } from "hono";

export function resolveLocale(c: Context): string {
	const queryLocale = c.req.query("locale");
	if (queryLocale) return queryLocale;

	const acceptLang = c.req.header("Accept-Language");
	if (acceptLang) {
		const primary = acceptLang.split(",")[0]?.split("-")[0];
		if (primary) return primary;
	}

	return "es";
}

export function parsePagination(c: Context): {
	page: number;
	perPage: number;
} {
	const page = Math.max(1, Number.parseInt(c.req.query("page") ?? "1", 10));
	const perPage = Math.min(
		100,
		Math.max(1, Number.parseInt(c.req.query("per_page") ?? "20", 10)),
	);
	return { page, perPage };
}
