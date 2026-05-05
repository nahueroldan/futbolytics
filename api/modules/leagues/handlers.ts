import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { parsePagination, resolveLocale } from "@/api/modules/shared/helpers";
import type {
	ApiResponse,
	PaginatedResponse,
} from "@/api/modules/shared/types";
import type { League, LeagueTranslation } from "@/lib/types";
import * as repository from "./repository";
import {
	getStandings,
	groupTranslationsByLeague,
	mapLeagueWithTranslations,
} from "./service";
import type { LeagueWithTranslations, StandingRow } from "./types";

export async function listLeagues(c: Context) {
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
}

export async function getLeagueDetail(c: Context) {
	const locale = resolveLocale(c);
	const slug = c.req.param("slug");
	if (!slug) {
		throw new HTTPException(400, { message: "Missing slug parameter" });
	}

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
}

export async function getLeagueSeasons(c: Context) {
	const slug = c.req.param("slug");
	if (!slug) {
		throw new HTTPException(400, { message: "Missing slug parameter" });
	}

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
	const seasons = seasonsResult.data as LeagueWithTranslations[] | null;
	const seasonsError = seasonsResult.error;

	if (seasonsError) {
		throw new HTTPException(500, { message: seasonsError.message });
	}

	return c.json<ApiResponse<LeagueWithTranslations[]>>({
		data: seasons ?? [],
	});
}

export async function handleGetStandings(c: Context) {
	const slug = c.req.param("slug");
	if (!slug) {
		throw new HTTPException(400, { message: "League slug is required" });
	}

	const seasonId = c.req.query("season");
	const group = c.req.query("group");
	const standings = await getStandings(slug, seasonId, group);

	if (!standings) {
		throw new HTTPException(404, { message: "League not found" });
	}

	return c.json<ApiResponse<StandingRow[]>>({ data: standings });
}
