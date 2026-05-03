import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { parsePagination, resolveLocale } from "@/api/modules/shared/helpers";
import type {
	ApiResponse,
	PaginatedResponse,
} from "@/api/modules/shared/types";
import type { League, LeagueTranslation, Season } from "@/lib/types";
import * as repository from "./repository";
import {
	groupTranslationsByLeague,
	mapLeagueWithTranslations,
} from "./service";
import type { LeagueWithTranslations } from "./types";

const leagues = new Hono();

leagues.get("/", async (c) => {
	const locale = resolveLocale(c);
	const { page, perPage } = parsePagination(c);
	const countryCode = c.req.query("country_code") ?? null;
	const tierQuery = c.req.query("tier");
	const tier = tierQuery ? Number.parseInt(tierQuery, 10) : null;

	const result = await repository.getLeagues(
		countryCode,
		tier !== null && !Number.isNaN(tier) ? tier : null,
		page,
		perPage,
	);
	const leaguesData = result.data as League[] | null;
	const count = result.count;
	const error = result.error;

	if (error) {
		throw new HTTPException(500, { message: error.message });
	}

	if (!leaguesData || leaguesData.length === 0) {
		return c.json<PaginatedResponse<LeagueWithTranslations>>({
			data: [],
			meta: { total: count ?? 0, page, per_page: perPage },
		});
	}

	const leagueIds = leaguesData.map((l) => l.id);
	const translationsResult =
		await repository.getLeagueTranslationsByLeagueIds(leagueIds);
	const translationsData = translationsResult.data as
		| LeagueTranslation[]
		| null;
	const translationsError = translationsResult.error;

	if (translationsError) {
		throw new HTTPException(500, { message: translationsError.message });
	}

	const translationsByLeague = groupTranslationsByLeague(
		translationsData ?? [],
	);
	const mapped = leaguesData.map((league) =>
		mapLeagueWithTranslations(
			league,
			translationsByLeague.get(league.id) ?? [],
			locale,
		),
	);

	return c.json<PaginatedResponse<LeagueWithTranslations>>({
		data: mapped,
		meta: { total: count ?? 0, page, per_page: perPage },
	});
});

leagues.get("/:slug", async (c) => {
	const locale = resolveLocale(c);
	const slug = c.req.param("slug");

	const leagueResult = await repository.getLeagueBySlug(slug);
	const league = leagueResult.data as League | null;
	const error = leagueResult.error;

	if (error) {
		if (error.code === "PGRST116") {
			throw new HTTPException(404, { message: "League not found" });
		}
		throw new HTTPException(500, { message: error.message });
	}

	if (!league) {
		throw new HTTPException(404, { message: "League not found" });
	}

	const translationsResult = await repository.getLeagueTranslationsByLeagueId(
		league.id,
	);
	const translationsData = translationsResult.data as
		| LeagueTranslation[]
		| null;
	const translationsError = translationsResult.error;

	if (translationsError) {
		throw new HTTPException(500, { message: translationsError.message });
	}

	const mapped = mapLeagueWithTranslations(
		league,
		translationsData ?? [],
		locale,
	);

	return c.json<ApiResponse<LeagueWithTranslations>>({ data: mapped });
});

leagues.get("/:slug/seasons", async (c) => {
	const slug = c.req.param("slug");

	const leagueResult = await repository.getLeagueBySlug(slug);
	const league = leagueResult.data as League | null;
	const leagueError = leagueResult.error;

	if (leagueError) {
		if (leagueError.code === "PGRST116") {
			throw new HTTPException(404, { message: "League not found" });
		}
		throw new HTTPException(500, { message: leagueError.message });
	}

	if (!league) {
		throw new HTTPException(404, { message: "League not found" });
	}

	const seasonsResult = await repository.getSeasonsByLeagueId(league.id);
	const seasons = seasonsResult.data as Season[] | null;
	const seasonsError = seasonsResult.error;

	if (seasonsError) {
		throw new HTTPException(500, { message: seasonsError.message });
	}

	return c.json<ApiResponse<Season[]>>({ data: seasons ?? [] });
});

export default leagues;
