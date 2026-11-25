import { beforeEach, describe, expect, it, vi } from "vitest";

const { queryMock } = vi.hoisted(() => ({ queryMock: vi.fn() }));

vi.mock("pg", () => ({
	Pool: class {
		query = queryMock;
		on = vi.fn();
	},
	types: { getTypeParser: vi.fn(() => (v: string) => v) },
}));

import * as fixtures from "@/api/modules/fixtures/repository";
import * as leagues from "@/api/modules/leagues/repository";
import * as players from "@/api/modules/players/repository";
import * as teams from "@/api/modules/teams/repository";

beforeEach(() => {
	queryMock.mockReset();
	vi.stubEnv("DATABASE_URL", "postgres://u:p@localhost:5432/test");
});

describe("teams repository", () => {
	it("paginates with LIMIT/OFFSET and returns the total count", async () => {
		queryMock
			.mockResolvedValueOnce({ rows: [{ slug: "boca" }] })
			.mockResolvedValueOnce({ rows: [{ count: "7" }] });

		const result = await teams.getTeams("AR", 3, 10);

		expect(result).toEqual({ data: [{ slug: "boca" }], error: null, count: 7 });
		const calls = queryMock.mock.calls;
		const dataCall = calls.find(([sql]) => /LIMIT/.test(sql));
		expect(dataCall?.[0]).toMatch(/country_code = \$1/);
		expect(dataCall?.[1]).toEqual(["AR", 10, 20]);
	});

	it("getTeamBySlug returns the row or a not-found error", async () => {
		queryMock.mockResolvedValueOnce({ rows: [{ id: "t1" }] });
		expect((await teams.getTeamBySlug("boca")).data).toEqual({ id: "t1" });

		queryMock.mockResolvedValueOnce({ rows: [] });
		const missing = await teams.getTeamBySlug("nope");
		expect(missing.data).toBeNull();
		expect(missing.error?.code).toBe("PGRST116");
	});
});

describe("leagues repository", () => {
	it("filters by country and tier using bind parameters", async () => {
		queryMock
			.mockResolvedValueOnce({ rows: [] })
			.mockResolvedValueOnce({ rows: [{ count: "0" }] });

		await leagues.getLeagues("AR", 1, 1, 20);

		const dataCall = queryMock.mock.calls.find(([sql]) => /LIMIT/.test(sql));
		expect(dataCall?.[0]).toMatch(/country_code = \$1 AND tier = \$2/);
		expect(dataCall?.[1]).toEqual(["AR", 1, 20, 0]);
	});

	it("never interpolates user input into the SQL text", async () => {
		queryMock.mockResolvedValue({ rows: [] });
		const evil = "'; DROP TABLE leagues; --";
		await leagues.getLeagueBySlug(evil);
		const [sql, params] = queryMock.mock.calls[0];
		expect(sql).not.toContain("DROP TABLE");
		expect(params).toEqual([evil]);
	});

	it("getStandingsBySeasonId adds the group filter when given", async () => {
		queryMock.mockResolvedValue({ rows: [{ points: 3 }] });
		const result = await leagues.getStandingsBySeasonId("s1", "A");
		const [sql, params] = queryMock.mock.calls[0];
		expect(sql).toMatch(/s\.group_name = \$2/);
		expect(params).toEqual(["s1", "A"]);
		expect(result.data).toEqual([{ points: 3 }]);
	});

	it("getCurrentSeasonByLeagueSlug returns a list with the season id", async () => {
		queryMock.mockResolvedValue({ rows: [{ id: "s1" }] });
		const result = await leagues.getCurrentSeasonByLeagueSlug("liga");
		expect(result.data).toEqual([{ id: "s1" }]);
	});
});

describe("fixtures repository", () => {
	it("builds filters, pagination and count from the same params", async () => {
		queryMock
			.mockResolvedValueOnce({ rows: [{ id: "f1" }] })
			.mockResolvedValueOnce({ rows: [{ count: "1" }] });

		const result = await fixtures.getFixtures({
			page: 2,
			perPage: 5,
			status: "finished",
			round: 3,
			team: "boca",
		});

		expect(result.count).toBe(1);
		const dataCall = queryMock.mock.calls.find(([sql]) => /LIMIT/.test(sql));
		expect(dataCall?.[1]).toEqual(["finished", 3, "boca", 5, 5]);
		const countCall = queryMock.mock.calls.find(([sql]) =>
			/COUNT\(\*\)/.test(sql),
		);
		expect(countCall?.[1]).toEqual(["finished", 3, "boca"]);
	});

	it("getFixtureById returns a single row or not-found", async () => {
		queryMock.mockResolvedValueOnce({ rows: [{ id: "f1", events: [] }] });
		expect((await fixtures.getFixtureById("f1")).data).toEqual({
			id: "f1",
			events: [],
		});

		queryMock.mockResolvedValueOnce({ rows: [] });
		expect((await fixtures.getFixtureById("x")).error?.code).toBe("PGRST116");
	});
});

describe("players repository", () => {
	it("getSquadByTeamSlug returns null team when the slug does not exist", async () => {
		queryMock.mockResolvedValueOnce({ rows: [] });
		expect(await players.getSquadByTeamSlug("nope")).toEqual({
			team: null,
			players: [],
		});
	});

	it("getSquadByTeamSlug returns the squad rows", async () => {
		queryMock
			.mockResolvedValueOnce({
				rows: [{ id: "t1", slug: "boca", name: "Boca", short_code: "BOC" }],
			})
			.mockResolvedValueOnce({
				rows: [
					{ shirt_number: 10, position_code: "MF", players: { id: "p1" } },
				],
			});

		const result = await players.getSquadByTeamSlug("boca");
		expect(result.team?.id).toBe("t1");
		expect(result.players).toHaveLength(1);
		expect(queryMock.mock.calls[1][1]).toEqual(["t1"]);
	});

	it("getTopPlayers binds season and stat type", async () => {
		queryMock.mockResolvedValue({ rows: [] });
		await players.getTopPlayers("s1", "goals");
		expect(queryMock.mock.calls[0][1]).toEqual(["s1", "goals"]);
	});

	it("getPlayerBySlug returns not-found for an unknown slug", async () => {
		queryMock.mockResolvedValue({ rows: [] });
		const result = await players.getPlayerBySlug("nobody");
		expect(result.data).toBeNull();
		expect(result.error?.code).toBe("PGRST116");
	});
});
