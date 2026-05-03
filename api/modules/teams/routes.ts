import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { resolveLocale } from "@/api/modules/shared/helpers";
import type { ApiResponse } from "@/api/modules/shared/types";
import type {
	Fixture,
	League,
	Season,
	Team,
	TeamTranslation,
} from "@/lib/types";
import { listTeams } from "./handlers";
import * as repository from "./repository";
import { mapTeamWithTranslations } from "./service";
import type { TeamWithTranslations } from "./types";

const teams = new Hono();

teams.get("/", listTeams);

teams.get("/:slug", async (c) => {
	const locale = resolveLocale(c);
	const slug = c.req.param("slug");

	const teamResult = await repository.getTeamBySlug(slug);
	const team = teamResult.data as Team | null;
	const error = teamResult.error;

	if (error) {
		if (error.code === "PGRST116") {
			throw new HTTPException(404, { message: "Team not found" });
		}
		throw new HTTPException(500, { message: error.message });
	}

	if (!team) {
		throw new HTTPException(404, { message: "Team not found" });
	}

	const translationsResult = await repository.getTeamTranslationsByTeamId(
		team.id,
	);
	const translationsData = translationsResult.data as TeamTranslation[] | null;
	const translationsError = translationsResult.error;

	if (translationsError) {
		throw new HTTPException(500, { message: translationsError.message });
	}

	const mapped = mapTeamWithTranslations(team, translationsData ?? [], locale);

	return c.json<ApiResponse<TeamWithTranslations>>({ data: mapped });
});

teams.get("/:slug/leagues", async (c) => {
	const slug = c.req.param("slug");

	const teamResult = await repository.getTeamBySlug(slug);
	const team = teamResult.data as Team | null;
	const teamError = teamResult.error;

	if (teamError) {
		if (teamError.code === "PGRST116") {
			throw new HTTPException(404, { message: "Team not found" });
		}
		throw new HTTPException(500, { message: teamError.message });
	}

	if (!team) {
		throw new HTTPException(404, { message: "Team not found" });
	}

	const fixturesResult = await repository.getFixturesByTeamId(team.id);
	const fixtures = fixturesResult.data as Pick<Fixture, "season_id">[] | null;
	const fixturesError = fixturesResult.error;

	if (fixturesError) {
		throw new HTTPException(500, { message: fixturesError.message });
	}

	if (!fixtures || fixtures.length === 0) {
		return c.json<ApiResponse<League[]>>({ data: [] });
	}

	const seasonIds = [...new Set(fixtures.map((f) => f.season_id))];

	const seasonsResult = await repository.getSeasonsByIds(seasonIds);
	const seasons = seasonsResult.data as Pick<Season, "league_id">[] | null;
	const seasonsError = seasonsResult.error;

	if (seasonsError) {
		throw new HTTPException(500, { message: seasonsError.message });
	}

	if (!seasons || seasons.length === 0) {
		return c.json<ApiResponse<League[]>>({ data: [] });
	}

	const leagueIds = [...new Set(seasons.map((s) => s.league_id))];

	const leaguesResult = await repository.getLeaguesByIds(leagueIds);
	const leaguesData = leaguesResult.data as League[] | null;
	const leaguesError = leaguesResult.error;

	if (leaguesError) {
		throw new HTTPException(500, { message: leaguesError.message });
	}

	return c.json<ApiResponse<League[]>>({ data: leaguesData ?? [] });
});

export default teams;
