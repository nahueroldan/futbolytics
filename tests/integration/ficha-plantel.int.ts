import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { getTeamLastLineup, getTeamSquad } from "@/lib/data";
import { cacheCalls, resetCacheStub } from "../helpers/next-cache-stub";
import { createTestDb, DB_URL, leagueIdOf, type TestDb } from "./db-helper";

/**
 * Plantel y ultima alineacion (lib/data/squad.ts) contra Postgres real: stats
 * agregadas desde match_lineup_players de partidos terminados, tags de cache y
 * serializacion JSON (lo que guarda unstable_cache).
 */
describe.skipIf(!DB_URL)("ficha: plantel y ultima formacion", () => {
	let db: TestDb;
	let home: string;
	let away: string;
	let seasonId: string;
	let phaseIds: string[];
	let nPhase = 0;
	const globalPool = globalThis as unknown as {
		__futbolyticsPool?: { end(): Promise<void> };
	};
	const prevUrl = process.env.DATABASE_URL;
	const roundtrip = <T>(v: T): T => JSON.parse(JSON.stringify(v));
	const q = (sql: string, params: unknown[] = []) => db.pool.query(sql, params);

	const fixture = async (date: string, status: string, hs = 1, as = 0) =>
		(
			await q(
				`INSERT INTO fixtures (season_id, phase_id, home_team_id, away_team_id, match_date, round, status, home_score, away_score)
				 VALUES ($1, $2, $3, $4, $5, 1, $6, $7, $8) RETURNING id`,
				[seasonId, phaseIds[nPhase++], home, away, date, status, hs, as],
			)
		).rows[0].id as string;

	const player = async (n: number, extra: Record<string, unknown> = {}) => {
		const { rows } = await q(
			`INSERT INTO players (slug, team_id, name, short_name, shirt_number, position, date_of_birth, height_cm, weight_kg)
			 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
			[
				`p-${n}`,
				home,
				`Jugador ${n}`,
				`J. Jugador${n}`,
				n,
				n === 1 ? "GK" : "MID",
				"dob" in extra ? extra.dob : "1995-03-04",
				"height" in extra ? extra.height : 180,
				"weight" in extra ? extra.weight : 75,
			],
		);
		await q(
			`INSERT INTO player_team_seasons (player_id, team_id, season_id, shirt_number, position_code, is_current)
			 VALUES ($1, $2, $3, $4, $5, $6)`,
			[
				rows[0].id,
				home,
				seasonId,
				n,
				n === 1 ? "GK" : "MID",
				extra.current ?? true,
			],
		);
		return rows[0].id as string;
	};

	const lp = (
		fx: string,
		pl: string,
		o: {
			starter?: boolean;
			place?: number | null;
			code?: string;
			minutes?: number;
			goals?: number;
			inMin?: number | null;
		} = {},
	) =>
		q(
			`INSERT INTO match_lineup_players (fixture_id, team_id, player_id, is_starter, formation_place, position_code,
			   position_group, minutes, goals, subbed_in_minute)
			 VALUES ($1, $2, $3, $4, $5, $6, 'MID', $7, $8, $9)`,
			[
				fx,
				home,
				pl,
				o.starter ?? false,
				o.place ?? null,
				o.code ?? "CM-L",
				o.minutes ?? 0,
				o.goals ?? 0,
				o.inMin ?? null,
			],
		);

	beforeAll(async () => {
		db = await createTestDb();
		const sep = DB_URL?.includes("?") ? "&" : "?";
		process.env.DATABASE_URL = `${DB_URL}${sep}options=-c%20search_path%3D${db.schema}`;
		delete globalPool.__futbolyticsPool;
		await q(`UPDATE seasons SET is_current = (name = '2026')`);
		const leagueId = await leagueIdOf(db.pool);
		seasonId = (
			await q(`SELECT id FROM seasons WHERE league_id = $1 AND name = '2026'`, [
				leagueId,
			])
		).rows[0].id;
		phaseIds = (
			await q(
				`SELECT id FROM season_phases WHERE season_id = $1 ORDER BY slug LIMIT 3`,
				[seasonId],
			)
		).rows.map((r) => r.id as string);
		const t = await q(`SELECT id FROM teams ORDER BY slug LIMIT 2`);
		[home, away] = t.rows.map((r) => r.id as string);
		for (const id of [home, away])
			await q(`INSERT INTO season_teams (season_id, team_id) VALUES ($1, $2)`, [
				seasonId,
				id,
			]);
	});

	afterAll(async () => {
		await globalPool.__futbolyticsPool?.end();
		delete globalPool.__futbolyticsPool;
		if (prevUrl === undefined) delete process.env.DATABASE_URL;
		else process.env.DATABASE_URL = prevUrl;
		await db?.drop();
	});

	beforeEach(() => resetCacheStub());

	it("sin plantel ni alineaciones: [] y null (degrada, no lanza)", async () => {
		expect(await getTeamSquad(home)).toEqual([]);
		expect(await getTeamLastLineup(home)).toBeNull();
	});

	it("agrega las stats solo de partidos terminados; sin partidos queda null", async () => {
		const f1 = await fixture("2026-02-01T20:00:00Z", "finished", 2, 1);
		const f2 = await fixture("2026-02-08T20:00:00Z", "finished", 0, 0);
		const futuro = await fixture("2099-01-01T20:00:00Z", "scheduled", 0, 0);
		const gk = await player(1);
		const mid = await player(2, { dob: null, height: null, weight: null });
		const nunca = await player(3);
		await player(4, { current: false }); // no vigente: no aparece
		for (const f of [f1, f2])
			await q(
				`INSERT INTO match_lineups (fixture_id, team_id, formation) VALUES ($1, $2, '4-2-3-1')`,
				[f, home],
			);
		await q(
			`INSERT INTO match_lineups (fixture_id, team_id, formation) VALUES ($1, $2, '4-4-2')`,
			[futuro, home],
		);
		await lp(f1, gk, { starter: true, place: 1, code: "G", minutes: 90 });
		await lp(f2, gk, { starter: true, place: 1, code: "G", minutes: 90 });
		await lp(f1, mid, { starter: true, place: 2, minutes: 90, goals: 2 });
		await lp(f2, mid, { minutes: 20, goals: 1, inMin: 70 });
		await lp(futuro, mid, { starter: true, place: 2, minutes: 90, goals: 9 });
		await q(
			`UPDATE match_lineup_players SET saves = 4, yellow_cards = 1 WHERE fixture_id = $1 AND player_id = $2`,
			[f1, gk],
		);

		const squad = roundtrip(await getTeamSquad(home));
		expect(squad.map((p) => p.name).sort()).toEqual([
			"Jugador 1",
			"Jugador 2",
			"Jugador 3",
		]);
		const by = (id: string) => squad.find((p) => p.id === id);
		expect(by(gk)?.stats).toMatchObject({
			played: 2,
			starts: 2,
			minutes: 180,
			saves: 4,
			yellowCards: 1,
			goals: 0,
		});
		// El partido futuro (programado) no suma; la entrada desde el banco cuenta como aparicion.
		expect(by(mid)?.stats).toMatchObject({
			played: 2,
			starts: 1,
			minutes: 110,
			goals: 3,
		});
		expect(by(mid)).toMatchObject({
			dateOfBirth: null,
			heightCm: null,
			weightKg: null,
			group: "MID",
		});
		expect(by(nunca)?.stats).toBeNull();
		expect(by(gk)).toMatchObject({
			shortName: "J. Jugador1",
			shirt: 1,
			group: "GK",
			dateOfBirth: "1995-03-04",
			heightCm: 180,
			weightKg: 75,
		});
		// Cache: tag `teams` + el de cada competencia publicada.
		const call = cacheCalls.find((c) => c.keyParts.includes("team-squad"));
		expect(call?.tags).toContain("teams");
		expect(call?.tags.some((t) => t.startsWith("comp:"))).toBe(true);
	});

	it("ultima alineacion: el partido terminado mas reciente con titulares", async () => {
		const lineup = roundtrip(await getTeamLastLineup(home));
		expect(lineup).not.toBeNull();
		expect(lineup?.formation).toBe("4-2-3-1");
		expect(lineup?.date).toContain("2026-02-08");
		expect(lineup?.isHome).toBe(true);
		expect(lineup?.goalsFor).toBe(0);
		expect(lineup?.rival.id).toBe(away);
		// Titular (el arquero) y suplente que entro; el que no jugo no aparece.
		expect(lineup?.players.map((p) => p.isStarter)).toEqual([true, false]);
		expect(lineup?.players[0]).toMatchObject({
			formationPlace: 1,
			positionCode: "G",
		});
		expect(lineup?.players[1]).toMatchObject({
			subbedInMinute: 70,
			goals: 1,
		});
		const call = cacheCalls.find((c) =>
			c.keyParts.includes("team-last-lineup"),
		);
		expect(call?.tags).toContain("teams");
	});

	it("el rival no tiene plantel ni alineacion propia", async () => {
		expect(await getTeamSquad(away)).toEqual([]);
		expect(await getTeamLastLineup(away)).toBeNull();
	});
});
