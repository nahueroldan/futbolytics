import { readFileSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { parseSeasonRules } from "../../lib/analytics/rules";
import {
	applyTotals,
	backfillSeasonTotals,
	sumStandings,
	TotalsMismatchError,
} from "../../scripts/pipeline/backfill-totals";
import { AR_LIGA_PROFESIONAL } from "../../scripts/pipeline/profiles/ar-liga-profesional";
import { espnScoreboardSchema } from "../../scripts/pipeline/sources/espn.schema";
import { createTestDb, DB_URL, type TestDb } from "./db-helper";

const fx = (name: string) =>
	JSON.parse(
		readFileSync(path.resolve("tests/fixtures/sources", name), "utf8"),
	);

/** HTTP falso con las capturas reales (nunca sale a la red). */
function fakeHttp(year: 2024 | 2025 | 2026) {
	const calls: string[] = [];
	return {
		calls,
		async getJson(_s: string, url: string) {
			calls.push(url);
			if (url.includes("scoreboard"))
				return fx(
					year === 2026
						? "espn-scoreboard-2026-completo.json"
						: `espn-scoreboard-${year}.json`,
				);
			if (year === 2024) return fx("espn-standings-2024.json");
			return fx(
				`espn-standings-${year === 2026 ? "2026" : "2025"}-${url.includes("seasontype=1") ? "apertura" : "clausura"}.json`,
			);
		},
	};
}

describe.skipIf(!DB_URL)(
	"backfill de totales de promedios (Postgres real)",
	() => {
		let db: TestDb;
		const q = async <T = Record<string, unknown>>(sql: string, p?: unknown[]) =>
			(await db.pool.query(sql, p)).rows as T[];
		const run = (year: 2024 | 2025 | 2026) =>
			backfillSeasonTotals(
				{ pool: db.pool, http: fakeHttp(year), log: () => undefined },
				AR_LIGA_PROFESIONAL,
				year,
			);
		const seasonId = async (name: string) =>
			(
				await q<{ id: string }>(
					`SELECT s.id FROM seasons s JOIN leagues l ON l.id = s.league_id
					  WHERE l.slug = 'liga-profesional' AND s.name = $1`,
					[name],
				)
			)[0].id;
		const teamId = async (slug: string) =>
			(
				await q<{ id: string }>(`SELECT id FROM teams WHERE slug = $1`, [slug])
			)[0].id;
		const total = async (slug: string, season: string) =>
			(
				await q<{
					points: number;
					played: number;
					source: string;
					source_url: string;
				}>(
					`SELECT points, played, source, source_url FROM relegation_season_totals
					  WHERE team_id = $1 AND season_id = $2`,
					[await teamId(slug), await seasonId(season)],
				)
			)[0];

		beforeAll(async () => {
			db = await createTestDb();
			// Misma sentencia que aplica la migracion en produccion (aca va despues de las
			// temporadas porque la migracion corre antes del seed en el schema de test).
			await db.pool.query(
				readFileSync(path.resolve("db/seeds/lpf-promedios.sql"), "utf8"),
			);
		});
		afterAll(async () => {
			await db?.drop();
		});

		it("el seed crea 2024 y 2027 sin pisar la temporada vigente, y es idempotente", async () => {
			const sql = readFileSync(
				path.resolve("db/seeds/lpf-promedios.sql"),
				"utf8",
			);
			await db.pool.query(sql);
			const seasons = await q<{ name: string; is_current: boolean }>(
				`SELECT s.name, s.is_current FROM seasons s JOIN leagues l ON l.id = s.league_id
				  WHERE l.slug = 'liga-profesional' ORDER BY s.name`,
			);
			expect(seasons).toEqual([
				{ name: "2024", is_current: false },
				{ name: "2025", is_current: false },
				{ name: "2026", is_current: true },
				{ name: "2027", is_current: false },
			]);
			const [{ n }] = await q<{ n: string }>(
				`SELECT count(*) AS n FROM seasons s JOIN season_phases p ON p.season_id = s.id
				  WHERE s.name IN ('2024', '2027')`,
			);
			expect(Number(n)).toBe(0);
		});

		it("la migracion de produccion es idempotente sobre una base ya sembrada", async () => {
			const up = readFileSync(
				path.resolve(
					"db/migrations/20261206120000_promedios_datos_historicos.sql",
				),
				"utf8",
			)
				.split("-- migrate:up")[1]
				.split("-- migrate:down")[0]
				.replaceAll("public.", `${db.schema}.`);
			const count = async () =>
				(
					await q<{ n: string }>(
						`SELECT (SELECT count(*) FROM seasons) + (SELECT count(*) FROM season_rules)
						      + (SELECT count(*) FROM teams) + (SELECT count(*) FROM source_mappings) AS n`,
					)
				)[0].n;
			const before = await count();
			await db.pool.query(up);
			await db.pool.query(up);
			expect(await count()).toBe(before);
		});

		it("season_rules 2026 (verificado con fuentes secundarias) y 2027 (sin verificar) validan con el schema", async () => {
			const rows = await q<{
				name: string;
				rules: unknown;
				source_url: string;
				verified_at: string | null;
			}>(
				`SELECT s.name, r.rules, r.source_url, r.verified_at::text AS verified_at FROM season_rules r
				   JOIN seasons s ON s.id = r.season_id ORDER BY s.name`,
			);
			expect(rows.map((r) => r.name)).toEqual(["2026", "2027"]);
			for (const r of rows) {
				const rules = parseSeasonRules(r.rules, AR_LIGA_PROFESIONAL.rules);
				expect(rules.relegation).toMatchObject({
					promedio_seasons: 3,
					by_promedio: 1,
					by_annual: 1,
				});
				expect(r.source_url).toMatch(/^https:\/\//);
				if (r.name === "2026") {
					expect(rules.relegation?.overlap).toContain(
						"el segundo cupo es del siguiente con menos puntos en la tabla anual (art. 93 del Reglamento General AFA",
					);
					expect(rules.relegation?.tie).toContain(
						"art. 26.2 del Reglamento de la LPF, que remite al art. 111",
					);
					expect(rules.relegation?.tie).not.toMatch(
						/cancha neutral|72 horas|alargue|diferencia de gol/i,
					);
					expect(r.source_url).toBe(
						"https://espndeportes.espn.com/futbol/argentina/nota/_/id/12190419/liga-de-argentina-como-quedo-tabla-descenso-promedios",
					);
					expect(r.verified_at).toBe("2026-12-14");
				} else {
					// 2027: la ventana 2025-2027 no esta confirmada, no se marca.
					expect(rules.relegation?.overlap).toMatch(/PENDIENTE/);
					expect(r.verified_at).toBeNull();
				}
			}
		});

		it("la migracion de reglas verificadas: pasa de sin verificar a verificado, es idempotente y no toca 2027", async () => {
			const up = readFileSync(
				path.resolve(
					"db/migrations/20261214120000_promedios_reglas_verificadas.sql",
				),
				"utf8",
			)
				.split("-- migrate:up")[1]
				.split("-- migrate:down")[0]
				.replaceAll("public.", `${db.schema}.`);
			// Estado de produccion antes de la migracion: 2026 con el texto PENDIENTE y sin verificar.
			await db.pool.query(
				`UPDATE season_rules r
				    SET verified_at = NULL,
				        source_url = 'https://example.com/prensa',
				        rules = jsonb_set(r.rules, '{relegation,overlap}', '"PENDIENTE"'::jsonb)
				   FROM seasons s WHERE s.id = r.season_id AND s.name = '2026'`,
			);
			const read = async () =>
				q<{
					name: string;
					verified_at: string | null;
					updated_at: string;
					overlap: string;
					source_url: string;
				}>(
					`SELECT s.name, r.verified_at::text AS verified_at, r.updated_at::text AS updated_at,
					        r.rules #>> '{relegation,overlap}' AS overlap, r.source_url
					   FROM season_rules r JOIN seasons s ON s.id = r.season_id ORDER BY s.name`,
				);
			const before = await read();
			expect(before[0]).toMatchObject({ name: "2026", verified_at: null });
			await db.pool.query(up);
			const once = await read();
			expect(once[0].verified_at).toBe("2026-12-14");
			expect(once[0].overlap).toMatch(
				/^Si un club es último en promedio y en tabla anual/,
			);
			expect(once[0].source_url).toMatch(
				/^https:\/\/espndeportes\.espn\.com\//,
			);
			// 2027 intacto.
			expect(once[1]).toEqual(before[1]);
			expect(once[1].verified_at).toBeNull();
			// Repetirla no cambia nada (ni updated_at): WHERE verified_at IS NULL.
			await db.pool.query(up);
			expect(await read()).toEqual(once);
		});

		it("los equipos historicos quedan con su mapping de ESPN (sin entrar en season_teams)", async () => {
			const rows = await q<{ external_id: string; slug: string }>(
				`SELECT m.external_id, t.slug FROM source_mappings m JOIN teams t ON t.id = m.internal_id
				  WHERE m.source = 'espn' AND m.entity_type = 'team' AND t.slug IN ('godoy-cruz', 'san-martin-san-juan')
				  ORDER BY t.slug`,
			);
			expect(rows).toEqual([
				{ external_id: "6756", slug: "godoy-cruz" },
				{ external_id: "7845", slug: "san-martin-san-juan" },
			]);
		});

		it("2024: inserta 28 equipos y repetir no cambia nada", async () => {
			const first = await run(2024);
			expect(first).toMatchObject({
				teams: 28,
				inserted: 28,
				updated: 0,
				unchanged: 0,
				unmapped: [],
				protectedTeams: [],
			});
			expect(await total("velez-sarsfield", "2024")).toMatchObject({
				points: 51,
				played: 27,
				source: "espn-standings",
			});
			expect((await total("godoy-cruz", "2024")).played).toBe(27);
			// Aldosivi y Gimnasia (Mendoza) no jugaron 2024: sin fila (cuentan 0/0 en la lectura).
			expect(await total("aldosivi", "2024")).toBeUndefined();
			const again = await run(2024);
			expect(again).toMatchObject({ inserted: 0, updated: 0, unchanged: 28 });
		});

		it("2025: suma Apertura + Clausura (32 PJ), incluye a San Martin SJ y no toca fixtures", async () => {
			const [{ n: before }] = await q<{ n: string }>(
				`SELECT count(*) AS n FROM fixtures`,
			);
			const r = await run(2025);
			expect(r).toMatchObject({ teams: 30, inserted: 30, unmapped: [] });
			expect((await total("san-martin-san-juan", "2025")).played).toBe(32);
			expect((await total("boca-juniors", "2025")).played).toBe(32);
			const [{ n: after }] = await q<{ n: string }>(
				`SELECT count(*) AS n FROM fixtures`,
			);
			expect(after).toBe(before);
		});

		it("2026 (pase a 2027): Apertura + Clausura suman 32 PJ, coinciden con los partidos y no tocan fixtures; repetir no cambia nada", async () => {
			const [{ n: before }] = await q<{ n: string }>(
				`SELECT count(*) AS n FROM fixtures`,
			);
			const first = await run(2026);
			expect(first).toMatchObject({ teams: 30, inserted: 30, unmapped: [] });
			expect((await total("boca-juniors", "2026")).played).toBe(32);
			expect(await total("boca-juniors", "2026")).toMatchObject({
				source: "espn-standings",
			});
			const [{ n: after }] = await q<{ n: string }>(
				`SELECT count(*) AS n FROM fixtures`,
			);
			expect(after).toBe(before);
			expect(await run(2026)).toMatchObject({
				inserted: 0,
				updated: 0,
				unchanged: 30,
			});
		});

		it("no pisa un total cargado a mano (source distinto) y lo reporta como protegido", async () => {
			const t = await teamId("river-plate");
			const s = await seasonId("2025");
			await db.pool.query(
				`UPDATE relegation_season_totals
				    SET points = 99, played = 30, source = 'ajuste-manual', source_url = 'https://afa.example/ajuste'
				  WHERE team_id = $1 AND season_id = $2`,
				[t, s],
			);
			const r = await run(2025);
			expect(r.protectedTeams).toEqual(["River Plate"]);
			expect(r).toMatchObject({ inserted: 0, updated: 0, unchanged: 29 });
			expect(await total("river-plate", "2025")).toEqual({
				points: 99,
				played: 30,
				source: "ajuste-manual",
				source_url: "https://afa.example/ajuste",
			});
		});

		it("corrige un total de espn-standings desactualizado (un solo update)", async () => {
			const t = await teamId("boca-juniors");
			await db.pool.query(
				`UPDATE relegation_season_totals SET points = 0 WHERE team_id = $1 AND season_id = $2`,
				[t, await seasonId("2025")],
			);
			const r = await run(2025);
			expect(r).toMatchObject({ inserted: 0, updated: 1, unchanged: 28 });
			expect((await total("boca-juniors", "2025")).points).toBeGreaterThan(0);
		});

		it("equipo sin mapping: se omite y se reporta; los demas se escriben", async () => {
			const client = await db.pool.connect();
			try {
				await client.query("BEGIN");
				const standings = sumStandings([fx("espn-standings-2024.json")], 2024);
				standings.set("999999", {
					espnId: "999999",
					name: "Club Fantasma",
					played: 27,
					points: 10,
				});
				const r = await applyTotals(client, {
					seasonId: await seasonId("2024"),
					totals: standings,
					sourceUrl: "x",
				});
				expect(r.unmapped).toEqual([
					{ espnId: "999999", name: "Club Fantasma" },
				]);
				expect(r.unchanged + r.updated).toBe(28);
				await client.query("ROLLBACK");
			} finally {
				client.release();
			}
		});

		it("una discrepancia tabla vs partidos falla sin escribir nada", async () => {
			await db.pool.query(`DELETE FROM relegation_season_totals`);
			const board = espnScoreboardSchema.parse(fx("espn-scoreboard-2024.json"));
			board.events[0].competitions[0].competitors[0].score = "7";
			const http = {
				async getJson(_s: string, url: string) {
					return url.includes("scoreboard")
						? board
						: fx("espn-standings-2024.json");
				},
			};
			await expect(
				backfillSeasonTotals(
					{ pool: db.pool, http, log: () => undefined },
					AR_LIGA_PROFESIONAL,
					2024,
				),
			).rejects.toBeInstanceOf(TotalsMismatchError);
			const [{ n }] = await q<{ n: string }>(
				`SELECT count(*) AS n FROM relegation_season_totals`,
			);
			expect(Number(n)).toBe(0);
		});

		it("falla con un mensaje claro si la temporada no existe en la base", async () => {
			await db.pool.query(`DELETE FROM seasons WHERE name = '2024'`);
			await expect(run(2024)).rejects.toThrow(/no existe la temporada 2024/);
		});
	},
);
