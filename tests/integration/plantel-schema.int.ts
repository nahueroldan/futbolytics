import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, DB_URL, type TestDb } from "./db-helper";

/** Schema de plantel y alineaciones (migracion plantel_alineaciones + seed de posiciones). */
describe.skipIf(!DB_URL)("plantel y alineaciones (Postgres real)", () => {
	let db: TestDb;
	let fixtureId: string;
	let homeId: string;
	let awayId: string;
	const players: string[] = [];

	const q = (sql: string, params: unknown[] = []) => db.pool.query(sql, params);
	let seq = 0;
	const addPlayer = async (team: string) => {
		seq += 1;
		const { rows } = await q(
			`INSERT INTO players (slug, team_id, name) VALUES ($1, $2, $3) RETURNING id`,
			[`jug-${seq}`, team, `Jugador ${seq}`],
		);
		return rows[0].id as string;
	};
	const addLp = (
		team: string,
		player: string,
		over: {
			starter?: boolean;
			place?: number | null;
			minutes?: number | null;
		} = {},
	) =>
		q(
			`INSERT INTO match_lineup_players (fixture_id, team_id, player_id, is_starter, formation_place, minutes)
			 VALUES ($1, $2, $3, $4, $5, $6)`,
			[
				fixtureId,
				team,
				player,
				over.starter ?? false,
				over.place ?? null,
				over.minutes ?? null,
			],
		);

	beforeAll(async () => {
		db = await createTestDb();
		const t = await q(`SELECT id FROM teams ORDER BY slug LIMIT 2`);
		[homeId, awayId] = t.rows.map((r) => r.id as string);
		const s = await q(`SELECT id, season_id FROM season_phases LIMIT 1`);
		const f = await q(
			`INSERT INTO fixtures (season_id, phase_id, home_team_id, away_team_id, match_date, round)
			 VALUES ($1, $2, $3, $4, now(), 1) RETURNING id`,
			[s.rows[0].season_id, s.rows[0].id, homeId, awayId],
		);
		fixtureId = f.rows[0].id;
		for (let i = 1; i <= 12; i++) players.push(await addPlayer(homeId));
		await q(
			`INSERT INTO match_lineups (fixture_id, team_id, formation) VALUES ($1, $2, '4-2-3-1')`,
			[fixtureId, homeId],
		);
	});
	afterAll(async () => {
		await db?.drop();
	});

	it("siembra las 4 posiciones con traducciones es/en y los codigos de ESPN", async () => {
		const pos = await q(`SELECT code FROM positions ORDER BY sort_order`);
		expect(pos.rows.map((r) => r.code)).toEqual(["GK", "DEF", "MID", "FWD"]);
		const tr = await q(
			`SELECT label FROM position_translations WHERE position_code = 'GK' AND locale = 'es'`,
		);
		expect(tr.rows[0].label).toBe("Arquero");
		const codes = await q(`SELECT code, position_group FROM position_codes`);
		const by = Object.fromEntries(
			codes.rows.map((r) => [r.code, r.position_group]),
		);
		expect(by.G).toBe("GK");
		expect(by["CD-L"]).toBe("DEF");
		expect(by.AM).toBe("MID");
		expect(by.RCF).toBe("FWD");
		expect(by.SUB).toBeNull();
	});

	it("el seed de posiciones es idempotente", async () => {
		await q(readFileSync("db/seeds/positions.sql", "utf8"));
		const n = await q(`SELECT count(*)::int AS n FROM position_codes`);
		expect(n.rows[0].n).toBe(24);
	});

	it("acepta 11 titulares con formation_place 1..11 y un suplente", async () => {
		for (let i = 0; i < 11; i++)
			await addLp(homeId, players[i], {
				starter: true,
				place: i + 1,
				minutes: 90,
			});
		await addLp(homeId, players[11], { minutes: 0 });
		const n = await q(
			`SELECT count(*)::int AS n FROM match_lineup_players WHERE is_starter`,
		);
		expect(n.rows[0].n).toBe(11);
	});

	it("rechaza formation_place duplicado, fuera de rango o en un suplente", async () => {
		const extra = await addPlayer(homeId);
		await expect(
			addLp(homeId, extra, { starter: true, place: 3 }),
		).rejects.toThrow(/match_lineup_players_place_uidx/);
		await expect(
			addLp(homeId, extra, { starter: true, place: 12 }),
		).rejects.toThrow(/match_lineup_players_place_check/);
		await expect(
			addLp(homeId, extra, { starter: false, place: 1 }),
		).rejects.toThrow(/match_lineup_players_place_check/);
	});

	it("rechaza minutes negativos, un jugador repetido en el partido y stats negativas", async () => {
		const extra = await addPlayer(homeId);
		await expect(addLp(homeId, extra, { minutes: -1 })).rejects.toThrow(
			/match_lineup_players_minutes_check/,
		);
		await expect(addLp(homeId, players[0])).rejects.toThrow(/duplicate key/);
		await expect(
			q(`UPDATE match_lineup_players SET goals = -1 WHERE player_id = $1`, [
				players[0],
			]),
		).rejects.toThrow(/match_lineup_players_stats_check/);
	});

	it("exige la cabecera de alineacion y valida la formacion", async () => {
		const p = await addPlayer(awayId);
		await expect(addLp(awayId, p)).rejects.toThrow(
			/match_lineup_players_lineup_fkey/,
		);
		await expect(
			q(
				`INSERT INTO match_lineups (fixture_id, team_id, formation) VALUES ($1, $2, 'abc')`,
				[fixtureId, awayId],
			),
		).rejects.toThrow(/match_lineups_formation_check/);
	});

	it("borrar la alineacion borra sus jugadores", async () => {
		await q(`DELETE FROM match_lineups WHERE fixture_id = $1`, [fixtureId]);
		const n = await q(`SELECT count(*)::int AS n FROM match_lineup_players`);
		expect(n.rows[0].n).toBe(0);
	});
});
