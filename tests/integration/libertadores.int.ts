import { readFileSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getCurrentSeasonIds, getTeams } from "@/lib/data";
import { withTransaction } from "../../scripts/pipeline/lib/db";
import { HttpClient } from "../../scripts/pipeline/lib/http";
import {
	AR_LIGA_PROFESIONAL,
	CONMEBOL_LIBERTADORES,
	enabledProfiles,
} from "../../scripts/pipeline/profiles";
import { type RunDeps, runSync } from "../../scripts/pipeline/run";
import {
	normalizeScoreboard,
	normalizeStandings,
} from "../../scripts/pipeline/sources/espn";
import {
	espnScoreboardSchema,
	espnStandingsSchema,
} from "../../scripts/pipeline/sources/espn.schema";
import type {
	SourceAdapter,
	SourceName,
	SourceSnapshot,
} from "../../scripts/pipeline/sources/types";
import { loadTeamMappings, seedMappings } from "../../scripts/seed-mappings";
import { fullSnapshot } from "../helpers/snapshot";
import { loadFixture } from "../unit/pipeline/helpers";
import { createTestDb, DB_URL, leagueIdOf, type TestDb } from "./db-helper";

const MIGRATION =
	"db/migrations/20261206130000_libertadores_datos_referencia.sql";

/** Snapshot de la edicion 2026 a partir de la captura REAL de ESPN (155 partidos). */
function libertadoresSnapshot(): SourceSnapshot {
	const warnings: string[] = [];
	const fixtures = normalizeScoreboard(
		espnScoreboardSchema.parse(
			loadFixture("espn-libertadores-scoreboard-2026.json"),
		),
		warnings,
		CONMEBOL_LIBERTADORES,
	);
	const standings = normalizeStandings(
		espnStandingsSchema.parse(
			loadFixture("espn-libertadores-standings-2026.json"),
		),
		"grupos",
	);
	return {
		source: "espn",
		fetchedAt: "2026-12-06T12:00:00.000Z",
		fixtures,
		standings,
		relegation: [],
		warnings,
		raw: [],
	};
}

const adapter = (name: SourceName, snap: SourceSnapshot): SourceAdapter => ({
	name,
	capabilities: {
		fixtures: true,
		standings: true,
		groups: true,
		relegation: false,
		kickoffIsUtc: true,
	},
	fetchSnapshot: async () => snap,
});
const none = (name: SourceName): SourceAdapter =>
	adapter(name, { ...fullSnapshot(name), fixtures: [], standings: [] });

describe.skipIf(!DB_URL)(
	"Copa Libertadores: preparacion (Postgres real)",
	() => {
		let db: TestDb;
		const globalPool = globalThis as unknown as { __futbolyticsPool?: unknown };
		const NOW = new Date("2026-12-06T12:00:00Z");
		const q = (sql: string, params: unknown[] = []) =>
			db.pool.query(sql, params);
		const count = async (sql: string, params: unknown[] = []) =>
			Number((await q(sql, params)).rows[0].count);
		const deps = (espn: SourceAdapter): RunDeps => ({
			pool: db.pool,
			http: new HttpClient(),
			adapters: { promiedos: none("promiedos"), espn },
			env: { SOURCE_PROMIEDOS_ENABLED: "false" },
			now: () => NOW,
			log: () => undefined,
			artifactsDir: `${process.env.TMPDIR ?? "/tmp"}/futbolytics-test-artifacts`,
		});
		/** Todo lo de la LPF que la Libertadores no debe tocar. */
		const lpfState = async (lpf: string) => ({
			fixtures: (
				await q(
					`SELECT f.* FROM fixtures f JOIN seasons s ON s.id = f.season_id WHERE s.league_id = $1 ORDER BY f.id`,
					[lpf],
				)
			).rows,
			seasonTeams: (
				await q(
					`SELECT st.* FROM season_teams st JOIN seasons s ON s.id = st.season_id WHERE s.league_id = $1 ORDER BY st.team_id`,
					[lpf],
				)
			).rows,
			groups: (
				await q(
					`SELECT g.* FROM team_phase_groups g
				   JOIN season_phases p ON p.id = g.phase_id JOIN seasons s ON s.id = p.season_id
				  WHERE s.league_id = $1 ORDER BY g.phase_id, g.team_id`,
					[lpf],
				)
			).rows,
			phases: (
				await q(
					`SELECT p.* FROM season_phases p JOIN seasons s ON s.id = p.season_id
				  WHERE s.league_id = $1 ORDER BY p.slug, s.name`,
					[lpf],
				)
			).rows,
			syncLog: (
				await q(`SELECT * FROM sync_log WHERE league_id = $1 ORDER BY id`, [
					lpf,
				])
			).rows,
			teams: (
				await q(
					`SELECT t.* FROM teams t WHERE t.country_code = 'AR' AND t.slug IN
				   (SELECT slug FROM teams WHERE id IN
				     (SELECT internal_id FROM source_mappings WHERE source = 'espn' AND entity_type = 'team'))
				  ORDER BY t.slug`,
				)
			).rows,
		});

		beforeAll(async () => {
			db = await createTestDb();
			globalPool.__futbolyticsPool = db.pool;
			await q(
				`UPDATE seasons SET is_current = (name = '2026') WHERE league_id = $1`,
				[await leagueIdOf(db.pool)],
			);
		});
		afterAll(async () => {
			delete globalPool.__futbolyticsPool;
			await db?.drop();
		});

		describe("datos de referencia (migracion)", () => {
			it("crea liga internacional sin pais, temporada 2026 actual y las 4 fases", async () => {
				const { rows: lg } = await q(
					`SELECT * FROM leagues WHERE scope = 'conmebol' AND slug = 'conmebol-libertadores'`,
				);
				expect(lg).toHaveLength(1);
				expect(lg[0]).toMatchObject({
					country_code: null,
					type: "cup",
					tier: 1,
				});
				const { rows: ss } = await q(
					`SELECT * FROM seasons WHERE league_id = $1`,
					[lg[0].id],
				);
				expect(ss).toHaveLength(1);
				expect(ss[0]).toMatchObject({
					name: "2026",
					year_start: 2026,
					year_end: 2026,
					is_current: true,
				});
				const { rows: ph } = await q(
					`SELECT slug, kind, tournament, legs, counts_for_annual, counts_for_relegation
				   FROM season_phases WHERE season_id = $1 ORDER BY slug`,
					[ss[0].id],
				);
				expect(ph).toEqual([
					{
						slug: "eliminatorias",
						kind: "playoff",
						tournament: "libertadores",
						legs: 2,
						counts_for_annual: false,
						counts_for_relegation: false,
					},
					{
						slug: "final",
						kind: "playoff",
						tournament: "libertadores",
						legs: 1,
						counts_for_annual: false,
						counts_for_relegation: false,
					},
					{
						slug: "grupos",
						kind: "regular",
						tournament: "libertadores",
						legs: 2,
						counts_for_annual: false,
						counts_for_relegation: false,
					},
					{
						slug: "previa",
						kind: "playoff",
						tournament: "libertadores",
						legs: 2,
						counts_for_annual: false,
						counts_for_relegation: false,
					},
				]);
				// Sin participantes ni partidos: no hay nada publicado.
				expect(
					await count(
						`SELECT count(*) FROM season_teams WHERE season_id = $1`,
						[ss[0].id],
					),
				).toBe(0);
			});

			it("las fases del perfil existen en la base y la migracion es idempotente", async () => {
				const mapped = new Set(
					Object.values(CONMEBOL_LIBERTADORES.espn.seasonSlugs).map(
						(m) => m.phase,
					),
				);
				const { rows } = await q(
					`SELECT p.slug FROM season_phases p JOIN seasons s ON s.id = p.season_id
				   JOIN leagues l ON l.id = s.league_id WHERE l.scope = 'conmebol'`,
				);
				expect(new Set(rows.map((r) => r.slug))).toEqual(mapped);

				const before = await q(
					`SELECT (SELECT count(*) FROM leagues) AS l, (SELECT count(*) FROM seasons) AS s,
				        (SELECT count(*) FROM season_phases) AS p`,
				);
				const sql = readFileSync(path.resolve(MIGRATION), "utf8")
					.split("-- migrate:up")[1]
					.split("-- migrate:down")[0]
					.replaceAll("public.", `${db.schema}.`);
				await q(sql);
				await q(sql);
				const after = await q(
					`SELECT (SELECT count(*) FROM leagues) AS l, (SELECT count(*) FROM seasons) AS s,
				        (SELECT count(*) FROM season_phases) AS p`,
				);
				expect(after.rows[0]).toEqual(before.rows[0]);
			});

			it("el perfil esta habilitado (publicada): el job programado recorre la LPF y despues la copa", () => {
				expect(CONMEBOL_LIBERTADORES.enabled).toBe(true);
				expect(enabledProfiles().map((p) => p.key)).toEqual([
					"ar/liga-profesional",
					"conmebol/libertadores",
					"ar/primera-nacional",
					"ar/primera-b",
					"ar/copa-argentina",
					"ar/supercopa-argentina",
					"ar/trofeo-de-campeones",
				]);
			});
		});

		describe("country_code nullable", () => {
			it("acepta NULL en leagues y teams (y la LPF sigue con 'AR')", async () => {
				await q(
					`INSERT INTO teams (slug, short_code, country_code, name) VALUES ('sin-pais', 'SPA', NULL, 'Sin Pais')`,
				);
				await q(
					`INSERT INTO leagues (slug, country_code, tier, type, scope) VALUES ('copa-sin-pais', NULL, 1, 'cup', 'zz')`,
				);
				expect(
					await count(`SELECT count(*) FROM teams WHERE country_code IS NULL`),
				).toBe(1);
				expect(
					await count(
						`SELECT count(*) FROM teams WHERE country_code = 'AR' AND slug <> 'sin-pais'`,
					),
				).toBe(
					loadTeamMappings().teams.length +
						loadTeamMappings().historical.length,
				);
				// La FK a countries sigue vigente para los valores no nulos.
				await expect(
					q(`UPDATE teams SET country_code = 'ZZ' WHERE slug = 'sin-pais'`),
				).rejects.toThrow(/fk_teams_country/);
			});

			it("seedMappings: sin countryCode es AR, con codigo lo usa y null queda NULL; no pisa un pais ya guardado", async () => {
				const base = {
					name: "X",
					shortCode: "XXX",
					promiedosId: null,
				};
				await withTransaction(db.pool, (c) =>
					seedMappings(c, {
						countries: { UY: "Uruguay" },
						teams: [
							{ ...base, slug: "t-default", espnId: "990001" },
							{ ...base, slug: "t-uy", espnId: "990002", countryCode: "UY" },
							{ ...base, slug: "t-null", espnId: "990003", countryCode: null },
						],
					}),
				);
				const get = async (slug: string) =>
					(await q(`SELECT country_code FROM teams WHERE slug = $1`, [slug]))
						.rows[0].country_code;
				expect(await get("t-default")).toBe("AR");
				expect(await get("t-uy")).toBe("UY");
				expect(await get("t-null")).toBeNull();
				// Reseed con otro pais: lo guardado manda; solo se completa un NULL.
				await withTransaction(db.pool, (c) =>
					seedMappings(c, {
						countries: { UY: "Uruguay", CL: "Chile" },
						teams: [
							{ ...base, slug: "t-uy", espnId: "990002", countryCode: "CL" },
							{ ...base, slug: "t-null", espnId: "990003", countryCode: "CL" },
						],
					}),
				);
				expect(await get("t-uy")).toBe("UY");
				expect(await get("t-null")).toBe("CL");
			});
		});

		describe("equipos de otros paises y LPF intacta", () => {
			let lpf: string;
			let lib: string;

			beforeAll(async () => {
				lpf = await leagueIdOf(db.pool);
				lib = await leagueIdOf(db.pool, "conmebol-libertadores");
			});

			it("la LPF sincroniza igual antes y despues de cargar la Libertadores", async () => {
				const lpfRun = await runSync(
					{ mode: "full", profile: AR_LIGA_PROFESIONAL },
					deps(adapter("espn", fullSnapshot("espn"))),
				);
				expect(lpfRun).toMatchObject({ status: "success", exitCode: 0 });
				const teamsBefore = (await getTeams()).map((t) => t.slug);
				const seasonsBefore = await getCurrentSeasonIds();
				const before = await lpfState(lpf);
				expect(before.fixtures.length).toBeGreaterThan(0);
				expect(teamsBefore).toHaveLength(30);

				// Upsert de los 40 clubes no argentinos (los 7 argentinos ya estan en la LPF).
				const conmebol = loadTeamMappings(
					"db/seeds/team_mappings_conmebol.json",
				);
				const seeded = await withTransaction(db.pool, (c) =>
					seedMappings(c, conmebol),
				);
				expect(seeded.teams).toBe(40);
				expect(
					await count(
						`SELECT count(*) FROM teams WHERE country_code IS NOT NULL AND country_code <> 'AR'`,
					),
				).toBeGreaterThanOrEqual(40);
				// Idempotente: repetirlo no cambia ni crea nada.
				const again = await withTransaction(db.pool, (c) =>
					seedMappings(c, conmebol),
				);
				expect(again.mappings).toBe(0);

				const libRun = await runSync(
					{ mode: "full", profile: CONMEBOL_LIBERTADORES },
					deps(adapter("espn", libertadoresSnapshot())),
				);
				expect(libRun).toMatchObject({
					status: "success",
					exitCode: 0,
					competition: "conmebol/libertadores",
					sourceUsed: "espn",
				});

				// La LPF no cambio en nada (partidos, participantes, zonas, fases, log, equipos).
				expect(await lpfState(lpf)).toEqual(before);
				// Con la copa publicada (`live`), el sitio suma sus clubes exclusivos (30 + 40 =
				// 70) y no pierde ninguno de la LPF. Su temporada ya contaba desde la migracion.
				const teamsAfter = (await getTeams()).map((t) => t.slug);
				expect(teamsAfter).toHaveLength(70);
				expect(teamsAfter).toEqual(expect.arrayContaining(teamsBefore));
				const seasonsAfter = await getCurrentSeasonIds();
				expect(seasonsBefore).toHaveLength(7);
				expect(seasonsAfter).toEqual(seasonsBefore);
			});

			it("carga la edicion 2026 con ida y vuelta, penales, grupos y los 47 participantes", async () => {
				const season = (
					await q(`SELECT id FROM seasons WHERE league_id = $1`, [lib])
				).rows[0].id as string;
				const byPhase = (
					await q(
						`SELECT p.slug, count(*)::int AS n,
					        count(f.tie_key)::int AS ties, count(f.leg)::int AS legs,
					        count(f.home_penalties)::int AS pens
					   FROM fixtures f JOIN season_phases p ON p.id = f.phase_id
					  WHERE f.season_id = $1 GROUP BY p.slug ORDER BY p.slug`,
						[season],
					)
				).rows;
				expect(byPhase).toEqual([
					{ slug: "eliminatorias", n: 28, ties: 28, legs: 28, pens: 6 },
					{ slug: "final", n: 1, ties: 0, legs: 0, pens: 0 },
					{ slug: "grupos", n: 96, ties: 0, legs: 0, pens: 0 },
					{ slug: "previa", n: 30, ties: 30, legs: 30, pens: 7 },
				]);
				expect(
					await count(
						`SELECT count(*) FROM season_teams WHERE season_id = $1`,
						[season],
					),
				).toBe(47);
				// Tablas de grupos: 8 grupos de 4.
				const groups = (
					await q(
						`SELECT g.group_name, count(*)::int AS n FROM team_phase_groups g
					   JOIN season_phases p ON p.id = g.phase_id
					  WHERE p.season_id = $1 AND p.slug = 'grupos'
					  GROUP BY g.group_name ORDER BY g.group_name`,
						[season],
					)
				).rows;
				expect(groups).toHaveLength(8);
				expect(groups.every((g) => g.n === 4)).toBe(true);
				// El grupo y el equipo local/visitante de la fase de grupos se repiten con la
				// localia invertida sin pisarse: 12 partidos por cada 4 equipos... (6 por grupo).
				expect(
					await count(
						`SELECT count(*) FROM fixtures f JOIN season_phases p ON p.id = f.phase_id
					  WHERE p.slug = 'grupos' AND f.season_id = $1 AND f.status = 'finished'`,
						[season],
					),
				).toBe(96);
				// Sin incidencias abiertas: todos los equipos tienen mapping.
				expect(
					await count(
						`SELECT count(*) FROM data_quality_issues WHERE league_id = $1 AND resolved_at IS NULL`,
						[lib],
					),
				).toBe(0);
			});

			it("repetir la sincronizacion no cambia nada", async () => {
				const before = (await q(`SELECT * FROM fixtures ORDER BY id`)).rows;
				const run = await runSync(
					{ mode: "full", profile: CONMEBOL_LIBERTADORES },
					deps(adapter("espn", libertadoresSnapshot())),
				);
				expect(run).toMatchObject({
					status: "success",
					inserted: 0,
					updated: 0,
				});
				expect((await q(`SELECT * FROM fixtures ORDER BY id`)).rows).toEqual(
					before,
				);
			});
		});
	},
);
