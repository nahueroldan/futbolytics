import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { parsePagination, resolveLocale } from "@/api/modules/shared/helpers";
import type { PaginatedResponse } from "@/api/modules/shared/types";
import type { Team, TeamTranslation } from "@/lib/types";
import * as repository from "./repository";
import { groupTranslationsByTeam, mapTeamWithTranslations } from "./service";
import type { TeamWithTranslations } from "./types";

export async function listTeams(c: Context) {
	const locale = resolveLocale(c);
	const { page, perPage } = parsePagination(c);
	const countryCode = c.req.query("country_code") ?? null;

	const result = await repository.getTeams(countryCode, page, perPage);
	const teamsData = result.data as Team[] | null;
	const count = result.count;
	const error = result.error;

	if (error) {
		throw new HTTPException(500, { message: error.message });
	}

	if (!teamsData || teamsData.length === 0) {
		return c.json<PaginatedResponse<TeamWithTranslations>>({
			data: [],
			meta: { total: count ?? 0, page, per_page: perPage },
		});
	}

	const teamIds = teamsData.map((t) => t.id);
	const translationsResult =
		await repository.getTeamTranslationsByTeamIds(teamIds);
	const translationsData = translationsResult.data as TeamTranslation[] | null;
	const translationsError = translationsResult.error;

	if (translationsError) {
		throw new HTTPException(500, { message: translationsError.message });
	}

	const translationsByTeam = groupTranslationsByTeam(
		(translationsData as TeamTranslation[] | null) ?? [],
	);
	const mapped = teamsData.map((team) =>
		mapTeamWithTranslations(
			team,
			translationsByTeam.get(team.id) ?? [],
			locale,
		),
	);

	return c.json<PaginatedResponse<TeamWithTranslations>>({
		data: mapped,
		meta: { total: count ?? 0, page, per_page: perPage },
	});
}
