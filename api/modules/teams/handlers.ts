import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { parsePagination } from "@/api/modules/shared/helpers";
import type { PaginatedResponse } from "@/api/modules/shared/types";
import type { Team } from "@/lib/types";
import * as repository from "./repository";
import { mapTeam } from "./service";
import type { TeamWithTranslations } from "./types";

export async function listTeams(c: Context) {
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

	const mapped = teamsData.map((team) => mapTeam(team));

	return c.json<PaginatedResponse<TeamWithTranslations>>({
		data: mapped,
		meta: { total: count ?? 0, page, per_page: perPage },
	});
}
