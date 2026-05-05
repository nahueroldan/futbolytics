import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { parsePagination } from "@/api/modules/shared/helpers";
import type {
	ApiResponse,
	PaginatedResponse,
} from "@/api/modules/shared/types";
import { fixturesQuerySchema } from "./schemas";
import { getFixtureDetail, listFixtures } from "./service";
import type { FixtureDetail, FixtureWithTeams } from "./types";

export async function handleListFixtures(c: Context) {
	const { page, perPage } = parsePagination(c);
	const query = fixturesQuerySchema.parse({
		page,
		per_page: perPage,
		status: c.req.query("status"),
		round: c.req.query("round"),
		date: c.req.query("date"),
		team: c.req.query("team"),
		season: c.req.query("season"),
	});

	const result = await listFixtures({
		page: query.page,
		perPage: query.per_page,
		status: query.status,
		round: query.round,
		date: query.date,
		team: query.team,
		season: query.season,
	});

	return c.json<PaginatedResponse<FixtureWithTeams>>({
		data: result.fixtures,
		meta: {
			total: result.total,
			page: query.page,
			per_page: query.per_page,
		},
	});
}

export async function handleGetFixture(c: Context) {
	const id = c.req.param("id");
	if (!id) {
		throw new HTTPException(400, { message: "Fixture ID is required" });
	}

	const result = await getFixtureDetail(id);

	if (!result) {
		throw new HTTPException(404, { message: "Fixture not found" });
	}

	return c.json<ApiResponse<FixtureDetail>>({ data: result });
}
