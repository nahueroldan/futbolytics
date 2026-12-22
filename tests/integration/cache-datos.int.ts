import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_COMPETITION_KEY } from "@/lib/competitions";
import {
	getAnnualStandings,
	getDayMatches,
	getFixtureDays,
	getFixtureIndex,
	getHeadToHeadMatches,
	getLastSuccessfulSync,
	getMatchEvents,
	getRecentResults,
	getRoundMatches,
	getSeasonContext,
	getSeasonMatches,
	getTeamMatches,
	getTeams,
	getUpcomingMatches,
	getZonePhaseProgress,
	getZoneStandings,
} from "@/lib/data";
import { cacheCalls, resetCacheStub } from "../helpers/next-cache-stub";
import { createTestDb, DB_URL, leagueIdOf, type TestDb } from "./db-helper";

/**
 * `unstable_cache` serializa el valor en JSON: cada lectura cacheada debe
 * devolver algo que sobreviva el viaje de ida y vuelta (sin Map/Set/Date/undefined).
 * Tambien se verifica que cada lectura registre el tag de su competencia.
 */
describe.skipIf(!DB_URL)("cache de datos: serializacion y tags", () => {
	let db: TestDb;
	let fixtureId: string;
	let phaseSlug: string;
	let day: string;
	const globalPool = globalThis as unknown as {
		__futbolyticsPool?: { end(): Promise<void> };
	};
	const prevUrl = process.env.DATABASE_URL;
	const roundtrip = <T>(v: T): T => JSON.parse(JSON.stringify(v));

	beforeAll(async () => {
		db = await createTestDb();
		// Pool REAL de lib/db (con sus parsers de fechas, que dejan strings) apuntado
		// al schema temporal: el pool del helper devolveria Date y ocultaria el bug.
		const sep = DB_URL?.includes("?") ? "&" : "?";
		process.env.DATABASE_URL = `${DB_URL}${sep}options=-c%20search_path%3D${db.schema}`;
		delete globalPool.__futbolyticsPool;
		await db.pool.query(`UPDATE seasons SET is_current = (name = '2026')`);
		const leagueId = await leagueIdOf(db.pool);
		const { rows: teams } = await db.pool.query(
			`SELECT id FROM teams ORDER BY slug LIMIT 2`,
		);
		const { rows: seasons } = await db.pool.query(
			`SELECT id FROM seasons WHERE league_id = $1 AND name = '2026'`,
			[leagueId],
		);
		const seasonId = seasons[0].id as string;
		const { rows: phases } = await db.pool.query(
			`SELECT id, slug FROM season_phases WHERE season_id = $1 AND kind = 'regular' ORDER BY slug LIMIT 1`,
			[seasonId],
		);
		phaseSlug = phases[0].slug;
		for (const t of teams)
			await db.pool.query(
				`INSERT INTO season_teams (season_id, team_id) VALUES ($1, $2)`,
				[seasonId, t.id],
			);
		const { rows } = await db.pool.query(
			`INSERT INTO fixtures (season_id, phase_id, home_team_id, away_team_id,
			   match_date, round, status, home_score, away_score)
			 VALUES ($1, $2, $3, $4, '2026-02-01T20:00:00Z', 1, 'finished', 2, 1)
			 RETURNING id, to_char(match_date AT TIME ZONE 'America/Argentina/Buenos_Aires', 'YYYY-MM-DD') AS day`,
			[seasonId, phases[0].id, teams[0].id, teams[1].id],
		);
		fixtureId = rows[0].id;
		day = rows[0].day;
		await db.pool.query(
			`INSERT INTO match_events (fixture_id, team_id, type, minute, seq)
			 VALUES ($1, $2, 'goal', 10, 1)`,
			[fixtureId, teams[0].id],
		);
		await db.pool.query(
			`INSERT INTO sync_log (source, league_id, finished_at, rows_inserted, rows_updated, status)
			 VALUES ('test', $1, '2026-11-01T10:00:00Z', 1, 0, 'success')`,
			[leagueId],
		);
	});

	afterAll(async () => {
		await globalPool.__futbolyticsPool?.end();
		delete globalPool.__futbolyticsPool;
		if (prevUrl === undefined) delete process.env.DATABASE_URL;
		else process.env.DATABASE_URL = prevUrl;
		await db?.drop();
	});

	beforeEach(() => resetCacheStub());

	it("cada lectura devuelve valores que sobreviven el JSON y deja el tag de la competencia", async () => {
		const ctx = await getSeasonContext();
		expect(ctx).not.toBeNull();
		const reads: Array<[string, () => Promise<unknown>]> = [
			["season-base", () => getSeasonContext()],
			["zone-progress", () => getZonePhaseProgress()],
			["zone-standings", () => getZoneStandings()],
			["annual-standings", () => getAnnualStandings()],
			["fixture-index", () => getFixtureIndex()],
			["round-matches", () => getRoundMatches(phaseSlug, 1)],
			["fixture-days", () => getFixtureDays()],
			["day-matches", () => getDayMatches(day)],
			["season-matches", () => getSeasonMatches()],
			["recent-results", () => getRecentResults(5)],
			["upcoming-matches", () => getUpcomingMatches(5)],
			["last-sync", () => getLastSuccessfulSync()],
			["match-events", () => getMatchEvents([fixtureId])],
		];
		for (const [name, read] of reads) {
			resetCacheStub();
			const value = await read();
			expect(roundtrip(value), name).toEqual(value);
			const call = cacheCalls.find((c) => c.keyParts.includes(name));
			expect(call, name).toBeDefined();
			expect(call?.tags).toEqual([`comp:${DEFAULT_COMPETITION_KEY}`]);
			expect(call?.revalidate).toBe(86_400);
		}
		expect((await getSeasonMatches()).length).toBe(1);
		expect(Object.keys(await getMatchEvents([fixtureId]))).toEqual([fixtureId]);
	});

	it("equipos, partidos de un equipo y H2H llevan el tag global y el de cada competencia live", async () => {
		const { rows } = await db.pool.query(
			`SELECT id FROM teams ORDER BY slug LIMIT 2`,
		);
		const [a, b] = rows.map((r) => r.id as string);
		for (const [name, read] of [
			["teams", () => getTeams()],
			["team-matches", () => getTeamMatches(a)],
			["h2h-matches", () => getHeadToHeadMatches(a, b)],
		] as const) {
			resetCacheStub();
			const value = await read();
			expect(roundtrip(value), name).toEqual(value);
			const call = cacheCalls.find((c) => c.keyParts.includes(name));
			expect(call?.tags, name).toEqual([
				"teams",
				`comp:${DEFAULT_COMPETITION_KEY}`,
				"comp:conmebol/libertadores",
				"comp:ar/primera-nacional",
				"comp:ar/primera-b",
				"comp:ar/copa-argentina",
				"comp:ar/supercopa-argentina",
				"comp:ar/trofeo-de-campeones",
			]);
		}
	});

	it("la clave incluye los parametros como strings serializados", async () => {
		await getRoundMatches(phaseSlug, 1);
		const call = cacheCalls.find((c) => c.keyParts.includes("round-matches"));
		expect(call?.keyParts).toEqual([
			"data",
			"round-matches",
			JSON.stringify(DEFAULT_COMPETITION_KEY),
			JSON.stringify(phaseSlug),
			"1",
		]);
	});
});
