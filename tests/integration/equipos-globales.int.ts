import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
	COMPETITIONS,
	type Competition,
	competitionKey,
	DEFAULT_COMPETITION_KEY,
} from "@/lib/competitions";
import {
	getHeadToHeadMatches,
	getLastSuccessfulSync,
	getTeamMatches,
	getTeams,
} from "@/lib/data";
import { groupByCompetition } from "@/lib/ui/competition-groups";
import { createTestDb, DB_URL, leagueIdOf, type TestDb } from "./db-helper";

const LPF = COMPETITIONS[0];
/** Competencia falsa: la base la tiene sembrada, el catalogo la declara por test. */
const FAKE: Competition = {
	...LPF,
	slug: "copa-falsa",
	scope: "zz",
	leagueSlug: "copa-falsa",
	name: { es: "Copa Falsa", en: "Fake Cup" },
};
const FAKE_KEY = competitionKey(FAKE);
const preview: readonly Competition[] = [LPF, { ...FAKE, status: "preview" }];
const live: readonly Competition[] = [LPF, { ...FAKE, status: "live" }];

describe.skipIf(!DB_URL)("equipos y H2H globales (multi-competencia)", () => {
	let db: TestDb;
	let a: string;
	let b: string;
	let c: string;
	let x: string;
	const slugs = new Map<string, string>();
	const globalPool = globalThis as unknown as { __futbolyticsPool?: unknown };

	const one = async (sql: string, params: unknown[] = []) =>
		(await db.pool.query(sql, params)).rows[0].id as string;
	const fixture = (
		season: string,
		phase: string,
		home: string,
		away: string,
		day: number,
		score: [number, number] | null,
	) =>
		db.pool.query(
			`INSERT INTO fixtures (season_id, phase_id, home_team_id, away_team_id,
			   match_date, round, status, home_score, away_score)
			 VALUES ($1, $2, $3, $4, $5, 1, $6, $7, $8)`,
			[
				season,
				phase,
				home,
				away,
				new Date(Date.UTC(2026, 10, day, 20)).toISOString(),
				score ? "finished" : "scheduled",
				score?.[0] ?? null,
				score?.[1] ?? null,
			],
		);

	beforeAll(async () => {
		db = await createTestDb();
		// lib/data usa el pool global: lo apuntamos al schema temporal.
		globalPool.__futbolyticsPool = db.pool;
		await db.pool.query(`UPDATE seasons SET is_current = (name = '2026')`);

		const { rows } = await db.pool.query(
			`SELECT id, slug FROM teams ORDER BY slug LIMIT 3`,
		);
		[a, b, c] = rows.map((r) => r.id as string);
		for (const r of rows) slugs.set(r.id, r.slug);
		x = await one(
			`INSERT INTO teams (slug, short_code, country_code, name)
			 VALUES ('exclusivo-copa', 'EXC', 'AR', 'Exclusivo Copa') RETURNING id`,
		);

		const lpfSeason = await one(
			`SELECT id FROM seasons WHERE league_id = $1 AND name = '2026'`,
			[await leagueIdOf(db.pool)],
		);
		const lpfPhase = await one(
			`SELECT id FROM season_phases WHERE season_id = $1 ORDER BY slug LIMIT 1`,
			[lpfSeason],
		);
		const fakeLeague = await one(
			`INSERT INTO leagues (slug, country_code, tier, type, scope)
			 VALUES ($1, 'AR', 1, 'cup', $2) RETURNING id`,
			[FAKE.leagueSlug, FAKE.scope],
		);
		const fakeSeason = await one(
			`INSERT INTO seasons (league_id, name, year_start, year_end, is_current)
			 VALUES ($1, '2026', 2026, 2026, true) RETURNING id`,
			[fakeLeague],
		);
		const fakePhase = await one(
			`INSERT INTO season_phases (season_id, slug, name, kind)
			 VALUES ($1, 'grupos', 'Fase de grupos', 'regular') RETURNING id`,
			[fakeSeason],
		);

		// Participantes: LPF = a, b, c; copa falsa = a, b, x (x es exclusivo).
		for (const t of [a, b, c])
			await db.pool.query(
				`INSERT INTO season_teams (season_id, team_id) VALUES ($1, $2)`,
				[lpfSeason, t],
			);
		for (const t of [a, b, x])
			await db.pool.query(
				`INSERT INTO season_teams (season_id, team_id) VALUES ($1, $2)`,
				[fakeSeason, t],
			);

		await fixture(lpfSeason, lpfPhase, a, b, 1, [2, 1]);
		await fixture(lpfSeason, lpfPhase, a, c, 20, null);
		await fixture(fakeSeason, fakePhase, a, x, 5, [1, 0]);
		await fixture(fakeSeason, fakePhase, b, a, 10, [0, 3]);

		// Syncs: la LPF mas vieja y la copa falsa mas reciente.
		const lpfLeague = await leagueIdOf(db.pool);
		for (const [league, finished] of [
			[lpfLeague, "2026-11-01T10:00:00Z"],
			[fakeLeague, "2026-11-30T10:00:00Z"],
		]) {
			await db.pool.query(
				`INSERT INTO sync_log (source, league_id, finished_at, rows_inserted, rows_updated, status)
				 VALUES ('test', $1, $2, 1, 0, 'success')`,
				[league, finished],
			);
		}
	});

	afterAll(async () => {
		delete globalPool.__futbolyticsPool;
		await db?.drop();
	});

	describe("getTeams", () => {
		it("con la copa en preview solo lista equipos de competencias publicadas", async () => {
			const ids = (await getTeams(preview)).map((t) => t.id);
			expect(ids).toEqual(expect.arrayContaining([a, b, c]));
			expect(ids).not.toContain(x);
		});

		it("el equipo exclusivo de la preview NO aparece, aunque tenga partidos", async () => {
			const teams = await getTeams(preview);
			expect(teams.some((t) => t.slug === "exclusivo-copa")).toBe(false);
		});

		it("un equipo que juega en ambas competencias aparece una sola vez", async () => {
			const ids = (await getTeams(live)).map((t) => t.id);
			expect(ids.filter((id) => id === a)).toHaveLength(1);
			expect(ids).toContain(x);
		});

		it("sin competencias publicadas no hay equipos", async () => {
			expect(await getTeams([{ ...LPF, status: "preview" }])).toEqual([]);
		});
	});

	describe("getTeamMatches", () => {
		it("lista partidos de las dos competencias cuando ambas estan publicadas", async () => {
			const matches = await getTeamMatches(a, live);
			expect(matches).toHaveLength(4);
			const groups = groupByCompetition(matches, live);
			expect(groups.map((g) => g.key)).toEqual([
				DEFAULT_COMPETITION_KEY,
				FAKE_KEY,
			]);
			expect(groups[0].items).toHaveLength(2);
			expect(groups[1].items).toHaveLength(2);
			expect(groups[1].competition?.name.es).toBe("Copa Falsa");
		});

		it("los partidos de una competencia en preview no se filtran a la ficha", async () => {
			const matches = await getTeamMatches(a, preview);
			expect(matches).toHaveLength(2);
			expect(
				matches.every((m) => m.competitionKey === DEFAULT_COMPETITION_KEY),
			).toBe(true);
		});

		it("con el catalogo real (una sola liga) todo es de la LPF y esta en orden cronologico", async () => {
			const matches = await getTeamMatches(a);
			expect(matches.map((m) => m.competitionKey)).toEqual([
				DEFAULT_COMPETITION_KEY,
				DEFAULT_COMPETITION_KEY,
			]);
			expect(matches[0].date < matches[1].date).toBe(true);
		});
	});

	describe("getHeadToHeadMatches", () => {
		it("incluye el cruce de ambas competencias con su clave, del mas reciente al mas viejo", async () => {
			const matches = await getHeadToHeadMatches(a, b, live);
			expect(matches.map((m) => m.competitionKey)).toEqual([
				FAKE_KEY,
				DEFAULT_COMPETITION_KEY,
			]);
			expect(matches[0].homeId).toBe(b);
			expect(matches[0].awayScore).toBe(3);
		});

		it("con la copa en preview solo queda el cruce de la LPF", async () => {
			const matches = await getHeadToHeadMatches(a, b, preview);
			expect(matches.map((m) => m.competitionKey)).toEqual([
				DEFAULT_COMPETITION_KEY,
			]);
		});

		it("equipos que no se enfrentaron: vacio", async () => {
			expect(await getHeadToHeadMatches(b, c, live)).toEqual([]);
		});
	});

	describe("getLastSuccessfulSync", () => {
		it("filtra por liga: el sync mas nuevo de otra competencia no cuenta", async () => {
			const last = await getLastSuccessfulSync(DEFAULT_COMPETITION_KEY);
			expect(new Date(last as string).toISOString()).toBe(
				"2026-11-01T10:00:00.000Z",
			);
		});

		it("una clave desconocida devuelve null", async () => {
			expect(await getLastSuccessfulSync("zz/no-existe")).toBeNull();
		});
	});
});
