import { readFileSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_COMPETITION_KEY } from "@/lib/competitions";
import { getPromedios } from "@/lib/data";
import { cacheCalls, resetCacheStub } from "../helpers/next-cache-stub";
import { createTestDb, DB_URL, leagueIdOf, type TestDb } from "./db-helper";

/**
 * Lectura de /promedios contra Postgres real: totales de temporadas cerradas
 * (`relegation_season_totals`) + zonas de la temporada actual
 * (`v_annual_standings`) + `season_rules`. Usa el pool REAL de lib/db apuntado
 * al schema temporal (igual que cache-datos.int.ts).
 */
describe.skipIf(!DB_URL)("promedios (Postgres real)", () => {
	let db: TestDb;
	let seasonId: string;
	const ids: Record<string, string> = {};
	const globalPool = globalThis as unknown as {
		__futbolyticsPool?: { end(): Promise<void> };
	};
	const prevUrl = process.env.DATABASE_URL;
	const q = async (sql: string, p?: unknown[]) =>
		(await db.pool.query(sql, p)).rows;
	const season = async (name: string) =>
		(
			await q(
				`SELECT s.id FROM seasons s JOIN leagues l ON l.id = s.league_id
				  WHERE l.slug = 'liga-profesional' AND s.name = $1`,
				[name],
			)
		)[0].id as string;
	const total = (slug: string, y: string, points: number, played: number) =>
		q(
			`INSERT INTO relegation_season_totals (team_id, season_id, points, played, source)
			 SELECT t.id, s.id, $3, $4, 'test'
			   FROM teams t, seasons s JOIN leagues l ON l.id = s.league_id AND l.slug = 'liga-profesional'
			  WHERE t.slug = $1 AND s.name = $2
			 ON CONFLICT (team_id, season_id) DO UPDATE SET points = $3, played = $4`,
			[slug, y, points, played],
		);

	beforeAll(async () => {
		db = await createTestDb();
		const sep = DB_URL?.includes("?") ? "&" : "?";
		process.env.DATABASE_URL = `${DB_URL}${sep}options=-c%20search_path%3D${db.schema}`;
		delete globalPool.__futbolyticsPool;
		// Datos de referencia de promedios (equipos historicos, 2024/2027, reglamento).
		await db.pool.query(
			readFileSync(path.resolve("db/seeds/lpf-promedios.sql"), "utf8"),
		);
		await db.pool.query(`UPDATE seasons SET is_current = (name = '2026')`);
		const leagueId = await leagueIdOf(db.pool);
		seasonId = await season("2026");
		const { rows: teams } = await db.pool.query(
			`SELECT id, slug FROM teams WHERE slug IN ('boca-juniors', 'river-plate', 'lanus')`,
		);
		for (const t of teams) ids[t.slug as string] = t.id as string;
		expect(Object.keys(ids)).toHaveLength(3);
		for (const t of teams)
			await q(`INSERT INTO season_teams (season_id, team_id) VALUES ($1, $2)`, [
				seasonId,
				t.id,
			]);
		const { rows: phases } = await db.pool.query(
			`SELECT id FROM season_phases WHERE season_id = $1 AND slug = 'apertura'`,
			[seasonId],
		);
		// Las posiciones de zona salen de team_phase_groups (las escribe el sync de standings).
		for (const slug of ["boca-juniors", "river-plate"])
			await q(
				`INSERT INTO team_phase_groups (phase_id, team_id, group_name) VALUES ($1, $2, 'A')`,
				[phases[0].id, ids[slug]],
			);
		// Boca le gana a River en la fase de zonas; Lanus todavia no jugo.
		await q(
			`INSERT INTO fixtures (season_id, phase_id, home_team_id, away_team_id,
			   match_date, round, status, home_score, away_score)
			 VALUES ($1, $2, $3, $4, '2026-02-01T20:00:00Z', 1, 'finished', 2, 0)`,
			[seasonId, phases[0].id, ids["boca-juniors"], ids["river-plate"]],
		);
		await q(
			`INSERT INTO sync_log (source, league_id, finished_at, rows_inserted, rows_updated, status)
			 VALUES ('test', $1, '2026-11-01T10:00:00Z', 1, 0, 'success')`,
			[leagueId],
		);
		// Cerradas: Boca y River jugaron 2024 y 2025; Lanus es ascendido (solo 2025).
		await total("boca-juniors", "2024", 50, 27);
		await total("boca-juniors", "2025", 60, 32);
		await total("river-plate", "2024", 40, 27);
		await total("river-plate", "2025", 30, 32);
		await total("lanus", "2025", 20, 32);
		// Ya no juega en 2026: no debe aparecer ni ocupar la zona de descenso.
		await total("godoy-cruz", "2024", 10, 27);
		await total("godoy-cruz", "2025", 10, 32);
	});

	afterAll(async () => {
		await globalPool.__futbolyticsPool?.end();
		delete globalPool.__futbolyticsPool;
		if (prevUrl === undefined) delete process.env.DATABASE_URL;
		else process.env.DATABASE_URL = prevUrl;
		await db?.drop();
	});

	beforeEach(() => resetCacheStub());

	it("combina totales cerrados con la temporada actual, filtra a los participantes y marca el descenso", async () => {
		const data = await getPromedios();
		expect(data.status).toBe("ok");
		if (data.status !== "ok") return;
		expect(data.seasonYear).toBe(2026);
		expect(data.years).toEqual([2024, 2025, 2026]);
		// Boca 113/60 y River 70/60; Godoy Cruz (sin equipo en 2026) no aparece.
		expect(data.rows.map((r) => r.team.slug)).toEqual([
			"boca-juniors",
			"river-plate",
			"lanus",
		]);
		const [boca, river, lanus] = data.rows;
		expect(boca.seasons).toEqual([
			{ seasonYear: 2024, points: 50, played: 27 },
			{ seasonYear: 2025, points: 60, played: 32 },
			{ seasonYear: 2026, points: 3, played: 1 },
		]);
		expect(boca.points).toBe(113);
		expect(boca.played).toBe(60);
		expect(boca.promedio).toBeCloseTo(113 / 60, 10);
		expect(river.points).toBe(70);
		expect(river.played).toBe(60);
		// Lanus: ascendido, sin partidos en 2026 (0/0) pero con 2025: cuenta lo jugado.
		expect(lanus.seasons[2]).toEqual({
			seasonYear: 2026,
			points: 0,
			played: 0,
		});
		expect(lanus.played).toBe(32);
		expect(lanus.promedio).toBeCloseTo(20 / 32, 10);
		expect(lanus.ascendido).toBe(true);
		expect(boca.ascendido).toBe(false);
		// by_promedio = 1 (season_rules 2026): desciende el ultimo.
		expect(data.rows.filter((r) => r.inRelegationZone)).toHaveLength(1);
		expect(lanus.inRelegationZone).toBe(true);
		// Reglamento 2026 verificado con fuentes secundarias (seed = migracion 20261214120000).
		expect(data.rules).toMatchObject({
			byPromedio: 1,
			byAnnual: 1,
			verifiedAt: "2026-12-14",
		});
		expect(data.rules?.sourceUrl).toMatch(
			/^https:\/\/espndeportes\.espn\.com\//,
		);
		// La temporada sigue en curso: nada se marca como descendido.
		expect(data.closed).toBe(false);
		expect(data.rows.every((r) => r.closedRelegation === null)).toBe(true);
	});

	it("la lectura sobrevive el JSON y lleva la clave y el tag de la competencia", async () => {
		const data = await getPromedios();
		expect(JSON.parse(JSON.stringify(data))).toEqual(data);
		const call = cacheCalls.find((c) => c.keyParts.includes("promedios"));
		expect(call).toBeDefined();
		expect(call?.tags).toEqual([`comp:${DEFAULT_COMPETITION_KEY}`]);
		expect(call?.keyParts).toEqual([
			"data",
			"promedios",
			JSON.stringify(DEFAULT_COMPETITION_KEY),
			JSON.stringify(seasonId),
		]);
	});

	it("verified_at se devuelve como fecha (string)", async () => {
		await q(
			`UPDATE season_rules SET verified_at = '2026-12-07' WHERE season_id = $1`,
			[seasonId],
		);
		const data = await getPromedios();
		expect(data.status).toBe("ok");
		if (data.status === "ok") expect(data.rules?.verifiedAt).toBe("2026-12-07");
		await q(
			`UPDATE season_rules SET verified_at = '2026-12-14' WHERE season_id = $1`,
			[seasonId],
		);
	});

	describe("temporada cerrada (zonas terminadas y sin playoffs pendientes)", () => {
		let clausuraFixtureId: string;
		beforeAll(async () => {
			const [clausura] = await q(
				`SELECT id FROM season_phases WHERE season_id = $1 AND slug = 'clausura'`,
				[seasonId],
			);
			// Boca le gana a Lanus en la Clausura: ambas fases de zonas quedan terminadas.
			const [f] = await q(
				`INSERT INTO fixtures (season_id, phase_id, home_team_id, away_team_id,
				   match_date, round, status, home_score, away_score)
				 VALUES ($1, $2, $3, $4, '2026-08-01T20:00:00Z', 1, 'finished', 1, 0)
				 RETURNING id`,
				[seasonId, clausura.id, ids["boca-juniors"], ids.lanus],
			);
			clausuraFixtureId = f.id as string;
		});
		afterAll(async () => {
			await q(`DELETE FROM fixtures WHERE id = $1`, [clausuraFixtureId]);
		});

		it("cerro: el ultimo del promedio baja por promedio y el cupo anual es del peor de la tabla anual que no bajo", async () => {
			const data = await getPromedios();
			if (data.status !== "ok") throw new Error("esperaba ok");
			expect(data.closed).toBe(true);
			const kind = Object.fromEntries(
				data.rows.map((r) => [r.team.slug, r.closedRelegation]),
			);
			// Promedio: Lanus ultimo (20/33). Anual: Boca 6, Lanus 0 (GD -1), River 0 (GD -2):
			// el peor de la anual que no bajo por promedio es River.
			expect(kind).toEqual({
				"boca-juniors": null,
				"river-plate": "annual",
				lanus: "promedio",
			});
			expect(data.annualUndecided).toBe(false);
		});

		it("un playoff cargado y sin terminar la reabre (no se marca a nadie)", async () => {
			const [po] = await q(
				`SELECT id FROM season_phases WHERE season_id = $1 AND slug = 'apertura-playoffs'`,
				[seasonId],
			);
			const [f] = await q(
				`INSERT INTO fixtures (season_id, phase_id, home_team_id, away_team_id,
				   match_date, round, status)
				 VALUES ($1, $2, $3, $4, '2026-12-20T20:00:00Z', 1, 'scheduled')
				 RETURNING id`,
				[seasonId, po.id, ids["boca-juniors"], ids["river-plate"]],
			);
			try {
				const data = await getPromedios();
				if (data.status !== "ok") throw new Error("esperaba ok");
				expect(data.closed).toBe(false);
				expect(data.rows.every((r) => r.closedRelegation === null)).toBe(true);
			} finally {
				await q(`DELETE FROM fixtures WHERE id = $1`, [f.id]);
			}
		});
	});

	it("sin reglamento muestra la tabla sin zona de descenso", async () => {
		const saved = await q(`SELECT * FROM season_rules WHERE season_id = $1`, [
			seasonId,
		]);
		await q(`DELETE FROM season_rules WHERE season_id = $1`, [seasonId]);
		const data = await getPromedios();
		await q(
			`INSERT INTO season_rules (season_id, rules, source_url, verified_at)
			 VALUES ($1, $2, $3, $4)`,
			[seasonId, saved[0].rules, saved[0].source_url, saved[0].verified_at],
		);
		expect(data.status).toBe("ok");
		if (data.status !== "ok") return;
		expect(data.rules).toBeNull();
		expect(data.years).toEqual([2024, 2025, 2026]);
		expect(data.rows.some((r) => r.inRelegationZone)).toBe(false);
	});

	it("si falta una temporada cerrada devuelve incomplete con los anios, sin lanzar", async () => {
		await q(
			`DELETE FROM relegation_season_totals WHERE season_id = (
			   SELECT s.id FROM seasons s JOIN leagues l ON l.id = s.league_id
			    WHERE l.slug = 'liga-profesional' AND s.name = '2025')`,
		);
		const data = await getPromedios();
		expect(data).toMatchObject({ status: "incomplete", missingYears: [2025] });
		await total("boca-juniors", "2025", 60, 32);
		await total("river-plate", "2025", 30, 32);
		await total("lanus", "2025", 20, 32);
		await total("godoy-cruz", "2025", 10, 32);
	});

	it("una temporada intermedia faltante de un equipo es incomplete (no se rellena con 0)", async () => {
		await q(
			`DELETE FROM relegation_season_totals
			  WHERE team_id = $1 AND season_id = (
			   SELECT s.id FROM seasons s JOIN leagues l ON l.id = s.league_id
			    WHERE l.slug = 'liga-profesional' AND s.name = '2025')`,
			[ids["river-plate"]],
		);
		const data = await getPromedios();
		await total("river-plate", "2025", 30, 32);
		expect(data).toMatchObject({ status: "incomplete", missingYears: [] });
	});
});
