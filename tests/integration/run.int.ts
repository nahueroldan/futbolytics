import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { HttpClient } from "../../scripts/pipeline/lib/http";
import {
	detectTournament,
	type RunDeps,
	runSync,
} from "../../scripts/pipeline/run";
import {
	type SourceAdapter,
	SourceError,
	type SourceName,
} from "../../scripts/pipeline/sources/types";
import { fullSnapshot } from "../helpers/snapshot";
import {
	addPromiedosMappings,
	createTestDb,
	DB_URL,
	leagueIdOf,
	type TestDb,
} from "./db-helper";

const okAdapter = (name: SourceName): SourceAdapter => ({
	name,
	capabilities: {
		fixtures: true,
		standings: true,
		groups: true,
		relegation: false,
		kickoffIsUtc: true,
	},
	fetchSnapshot: async () => fullSnapshot(name),
});
const failingAdapter = (name: SourceName): SourceAdapter => ({
	...okAdapter(name),
	fetchSnapshot: async () => {
		throw new SourceError("schema_error", "no valida", name, { raw: true }, [
			"league: requerido",
		]);
	},
});

/** Adaptador que entrega el snapshot dado (sin standings: no se concilia). */
const snapshotAdapter = (
	name: SourceName,
	make: () => ReturnType<typeof fullSnapshot>,
): SourceAdapter => ({
	...okAdapter(name),
	fetchSnapshot: async () => ({ ...make(), standings: [] }),
});

describe.skipIf(!DB_URL)("run (Postgres real, schema temporal)", () => {
	let db: TestDb;
	const deps = (
		adapters: Record<SourceName, SourceAdapter>,
		env: Record<string, string | undefined> = {},
	): RunDeps => ({
		pool: db.pool,
		http: new HttpClient(),
		adapters,
		env,
		now: () => new Date("2026-11-25T12:00:00Z"),
		log: () => undefined,
		artifactsDir: `${process.env.TMPDIR ?? "/tmp"}/futbolytics-test-artifacts`,
	});
	const count = async (sql: string) =>
		Number((await db.pool.query(sql)).rows[0].count);

	beforeAll(async () => {
		db = await createTestDb();
		await db.pool.query(`UPDATE seasons SET is_current = (name = '2026')`);
	});
	afterAll(async () => {
		await db?.drop();
	});

	it("results sin partidos pendientes termina sin requests (skipped)", async () => {
		let fetched = false;
		const spy: SourceAdapter = {
			...okAdapter("promiedos"),
			fetchSnapshot: async () => {
				fetched = true;
				return fullSnapshot("promiedos");
			},
		};
		const out = await runSync(
			{ mode: "results" },
			deps({ promiedos: spy, espn: spy }),
		);
		expect(out.status).toBe("skipped");
		expect(fetched).toBe(false);
	});

	it("Promiedos falla: ESPN solo actualiza; no crea partidos", async () => {
		const out = await runSync(
			{ mode: "backfill" },
			deps({ promiedos: failingAdapter("promiedos"), espn: okAdapter("espn") }),
		);
		// Sin partidos en la base, los standings de ESPN no concilian: partial / exit 2.
		expect(out).toMatchObject({
			status: "partial",
			exitCode: 2,
			sourceUsed: "espn",
			inserted: 0,
		});
		expect(await count(`SELECT count(*) FROM fixtures`)).toBe(0);
	});

	it("backfill con --espn-bootstrap carga y concilia standings sin diferencias", async () => {
		const out = await runSync(
			{ mode: "backfill", espnBootstrap: true },
			deps({ promiedos: failingAdapter("promiedos"), espn: okAdapter("espn") }),
		);
		expect(out).toMatchObject({ status: "success", exitCode: 0, inserted: 15 });
		expect(out.reconcile).toEqual({ compared: 30, mismatches: 0 });
		const log = (
			await db.pool.query(`SELECT * FROM sync_log WHERE id = $1`, [out.syncId])
		).rows[0];
		expect(log).toMatchObject({
			mode: "backfill",
			status: "success",
			source_used: "espn",
		});
		expect(log.payload_hash).toMatch(/^[0-9a-f]{64}$/);
		expect(log.finished_at).not.toBeNull();
	});

	it("results con Promiedos OK escribe Promiedos (idempotente: 0 cambios)", async () => {
		await db.pool.query(
			`UPDATE fixtures SET status = 'scheduled', home_score = NULL, away_score = NULL WHERE round = 1 AND id = (SELECT id FROM fixtures ORDER BY id LIMIT 1)`,
		);
		const { addPromiedosMappings } = await import("./db-helper");
		await addPromiedosMappings(db.pool);
		const adapters = {
			promiedos: okAdapter("promiedos"),
			espn: okAdapter("espn"),
		};
		const first = await runSync({ mode: "results" }, deps(adapters));
		expect(first.sourceUsed).toBe("promiedos");
		expect(first.updated).toBe(1);
		// Ya no hay pendientes: results no hace requests.
		expect((await runSync({ mode: "results" }, deps(adapters))).status).toBe(
			"skipped",
		);
		// full vuelve a aplicar el mismo contenido: cero cambios.
		const second = await runSync({ mode: "full" }, deps(adapters));
		expect(second).toMatchObject({
			status: "success",
			inserted: 0,
			updated: 0,
		});
	});

	it("diferencia de standings: status partial y exit code 2", async () => {
		const bad = okAdapter("promiedos");
		bad.fetchSnapshot = async () => {
			const s = fullSnapshot("promiedos");
			s.standings[0].points += 3;
			return s;
		};
		const out = await runSync(
			{ mode: "full" },
			deps({ promiedos: bad, espn: okAdapter("espn") }),
		);
		expect(out.exitCode).toBe(2);
		expect(out.status).toBe("partial");
		expect(
			await count(
				`SELECT count(*) FROM data_quality_issues WHERE kind = 'standings_mismatch' AND resolved_at IS NULL`,
			),
		).toBe(1);
	});

	it("error SQL en la escritura: falla, hace rollback y sync_log NO queda en success", async () => {
		await db.pool.query(`DELETE FROM fixtures`);
		await db.pool.query(
			`ALTER TABLE team_phase_groups RENAME TO team_phase_groups_x`,
		);
		let out: Awaited<ReturnType<typeof runSync>>;
		try {
			out = await runSync(
				{ mode: "backfill" },
				deps({ promiedos: okAdapter("promiedos"), espn: okAdapter("espn") }),
			);
		} finally {
			await db.pool.query(
				`ALTER TABLE team_phase_groups_x RENAME TO team_phase_groups`,
			);
		}
		expect(out.status).toBe("failed");
		expect(out.exitCode).toBe(1);
		const log = (
			await db.pool.query(
				`SELECT status, error_message, finished_at FROM sync_log WHERE id = $1`,
				[out.syncId],
			)
		).rows[0];
		expect(log.status).toBe("failed");
		expect(log.error_message).toContain("team_phase_groups");
		expect(log.finished_at).not.toBeNull();
		expect(await count(`SELECT count(*) FROM fixtures`)).toBe(0);
		expect(
			await count(
				`SELECT count(*) FROM sync_log WHERE status = 'success' AND id = '${out.syncId}'`,
			),
		).toBe(0);
	});

	describe("ESPN como fuente primaria efectiva", () => {
		const scheduled3 = (mutate?: (f: NormalizedFixtureLike) => void) => () => {
			const snap = fullSnapshot("espn");
			snap.fixtures[3] = {
				...snap.fixtures[3],
				status: "scheduled",
				homeScore: null,
				awayScore: null,
			};
			mutate?.(snap.fixtures[3]);
			return snap;
		};
		type NormalizedFixtureLike = ReturnType<
			typeof fullSnapshot
		>["fixtures"][number];
		const reset = async () => {
			await db.pool.query(`DELETE FROM fixtures`);
			await db.pool.query(
				`DELETE FROM source_mappings WHERE entity_type = 'fixture'`,
			);
			await db.pool.query(`DELETE FROM sync_log`);
		};
		const promiedosDown = failingAdapter("promiedos");
		const off = { SOURCE_PROMIEDOS_ENABLED: "false" };

		it("Promiedos desactivado: ESPN crea y luego reprograma (mismo registro, nueva fecha y horario)", async () => {
			await reset();
			const first = await runSync(
				{ mode: "full" },
				deps(
					{
						promiedos: promiedosDown,
						espn: snapshotAdapter("espn", scheduled3()),
					},
					off,
				),
			);
			expect(first).toMatchObject({
				status: "success",
				exitCode: 0,
				sourceUsed: "espn",
				inserted: 15,
			});
			const idOf = async () =>
				(
					await db.pool.query(
						`SELECT f.id, f.round, f.match_date FROM fixtures f
						  JOIN source_mappings m ON m.internal_id = f.id AND m.external_id = 'espn-fx-3'`,
					)
				).rows[0];
			const before = await idOf();
			const second = await runSync(
				{ mode: "full" },
				deps(
					{
						promiedos: promiedosDown,
						espn: snapshotAdapter(
							"espn",
							scheduled3((f) => {
								f.kickoffUtc = "2026-05-02T21:00:00.000Z";
								f.round = 7;
							}),
						),
					},
					off,
				),
			);
			expect(second).toMatchObject({ exitCode: 0, inserted: 0, updated: 1 });
			const after = await idOf();
			expect(after.id).toBe(before.id);
			expect(after.round).toBe(7);
			expect(after.match_date.toISOString()).toBe("2026-05-02T21:00:00.000Z");
			expect(await count(`SELECT count(*) FROM fixtures`)).toBe(15);
		});

		it("Promiedos activo pero caido (no persistente): ESPN solo actualiza; en full un partido nuevo sin crear es exit 2", async () => {
			await reset();
			// 14 de 15 partidos existen; falta uno.
			await runSync(
				{ mode: "full" },
				deps(
					{
						promiedos: promiedosDown,
						espn: snapshotAdapter("espn", scheduled3()),
					},
					off,
				),
			);
			await db.pool.query(`DELETE FROM sync_log`);
			await db.pool.query(
				`DELETE FROM fixtures WHERE id = (SELECT f.id FROM fixtures f JOIN source_mappings m ON m.internal_id = f.id AND m.external_id = 'espn-fx-14')`,
			);
			const alerted = await runSync(
				{ mode: "full" },
				deps({
					promiedos: promiedosDown,
					espn: snapshotAdapter("espn", scheduled3()),
				}),
			);
			expect(alerted).toMatchObject({
				status: "partial",
				exitCode: 2,
				sourceUsed: "espn",
				inserted: 0,
			});
			expect(alerted.warnings.join("\n")).toContain("no creados");
			expect(await count(`SELECT count(*) FROM fixtures`)).toBe(14);
			// Fuera de full (results/backfill) no alerta.
			await db.pool.query(`DELETE FROM sync_log`);
			const backfill = await runSync(
				{ mode: "backfill" },
				deps({
					promiedos: promiedosDown,
					espn: snapshotAdapter("espn", scheduled3()),
				}),
			);
			expect(backfill.exitCode).toBe(0);
		});

		it("Promiedos sin entregar en 3 corridas seguidas: ESPN pasa a primaria completa", async () => {
			const seedLog = async (n: number) => {
				await db.pool.query(`DELETE FROM sync_log`);
				for (let i = 0; i < n; i++)
					await db.pool.query(
						`INSERT INTO sync_log (source, status, mode, source_used, started_at, league_id)
						 VALUES ('lpf', 'success', 'full', 'espn', now() - ($1 || ' hours')::interval,
						         (SELECT id FROM leagues WHERE slug = 'liga-profesional'))`,
						[String(i + 1)],
					);
			};
			await reset();
			await seedLog(2);
			const notYet = await runSync(
				{ mode: "full" },
				deps({
					promiedos: promiedosDown,
					espn: snapshotAdapter("espn", scheduled3()),
				}),
			);
			expect(notYet.inserted).toBe(0);
			await seedLog(3);
			const persistent = await runSync(
				{ mode: "full" },
				deps({
					promiedos: promiedosDown,
					espn: snapshotAdapter("espn", scheduled3()),
				}),
			);
			expect(persistent).toMatchObject({ exitCode: 0, inserted: 15 });
			expect(persistent.warnings.join("\n")).toContain("fuente primaria");
			// Una corrida con Promiedos entre medio corta la racha.
			await seedLog(2);
			await db.pool.query(
				`INSERT INTO sync_log (source, status, mode, source_used, started_at, league_id)
				 VALUES ('lpf', 'success', 'full', 'promiedos', now() - interval '30 minutes',
				         (SELECT id FROM leagues WHERE slug = 'liga-profesional'))`,
			);
			await db.pool.query(`DELETE FROM fixtures`);
			const broken = await runSync(
				{ mode: "full" },
				deps({
					promiedos: promiedosDown,
					espn: snapshotAdapter("espn", scheduled3()),
				}),
			);
			expect(broken.inserted).toBe(0);
		});

		it("Promiedos responde pero sin mappings (promiedosId null): cae a ESPN en vez de congelarse", async () => {
			await reset();
			await db.pool.query(
				`DELETE FROM source_mappings WHERE source = 'promiedos' AND entity_type = 'team'`,
			);
			// Hay partidos cargados; Promiedos entrega un snapshot valido pero inmapeable.
			await runSync(
				{ mode: "full" },
				deps(
					{
						promiedos: promiedosDown,
						espn: snapshotAdapter("espn", scheduled3()),
					},
					off,
				),
			);
			const out = await runSync(
				{ mode: "full" },
				deps({
					promiedos: snapshotAdapter("promiedos", () =>
						fullSnapshot("promiedos"),
					),
					espn: snapshotAdapter("espn", scheduled3()),
				}),
			);
			expect(out.sourceUsed).toBe("espn");
			expect(out.warnings.join("\n")).toMatch(
				/promiedos: low_coverage: .*0\/15 partidos con equipos mapeados/,
			);
			// Con los mappings cargados, el mismo snapshot si se usa.
			await addPromiedosMappings(db.pool);
			const ok = await runSync(
				{ mode: "full" },
				deps({
					promiedos: snapshotAdapter("promiedos", () =>
						fullSnapshot("promiedos"),
					),
					espn: snapshotAdapter("espn", scheduled3()),
				}),
			);
			expect(ok.sourceUsed).toBe("promiedos");
		});
	});
});

describe.skipIf(!DB_URL)(
	"detectTournament (Postgres real, schema temporal)",
	() => {
		let db: TestDb;
		beforeAll(async () => {
			db = await createTestDb();
		});
		afterAll(async () => {
			await db?.drop();
		});

		it("filtra por liga: un partido mas cercano de otra liga no cambia el torneo", async () => {
			const { rows: teams } = await db.pool.query(
				`SELECT id FROM teams ORDER BY id LIMIT 4`,
			);
			const insertFixture = async (
				leagueSlug: string,
				phaseSlug: string,
				date: string,
				home: string,
				away: string,
			) => {
				await db.pool.query(
					`INSERT INTO fixtures (season_id, phase_id, home_team_id, away_team_id, match_date, round)
				 SELECT s.id, p.id, $3, $4, $5::timestamptz, 1
				   FROM seasons s JOIN leagues l ON l.id = s.league_id
				   JOIN season_phases p ON p.season_id = s.id
				  WHERE l.slug = $1 AND p.slug = $2 AND s.year_start = 2026`,
					[leagueSlug, phaseSlug, home, away, date],
				);
			};
			// Liga falsa con las mismas fases (apertura/clausura) y un partido de clausura
			// a 1 hora de `now`, mas cerca que el de la LPF (apertura, 10 dias antes).
			await db.pool.query(
				`INSERT INTO leagues (slug, country_code, tier, type) VALUES ('liga-falsa', 'AR', 1, 'league')`,
			);
			await db.pool.query(
				`INSERT INTO seasons (league_id, name, year_start, year_end, is_current)
			 SELECT id, '2026', 2026, 2026, true FROM leagues WHERE slug = 'liga-falsa'`,
			);
			await db.pool.query(
				`INSERT INTO season_phases (season_id, slug, name, kind)
			 SELECT s.id, v.slug, v.slug, 'regular'
			   FROM seasons s JOIN leagues l ON l.id = s.league_id
			  CROSS JOIN (VALUES ('apertura'), ('clausura')) AS v(slug)
			  WHERE l.slug = 'liga-falsa'`,
			);
			await db.pool.query(
				`UPDATE seasons SET is_current = (name = '2026') WHERE name = '2026'`,
			);
			await insertFixture(
				"liga-profesional",
				"apertura",
				"2026-11-15T12:00:00Z",
				teams[0].id,
				teams[1].id,
			);
			await insertFixture(
				"liga-falsa",
				"clausura",
				"2026-11-25T11:00:00Z",
				teams[2].id,
				teams[3].id,
			);
			const now = new Date("2026-11-25T12:00:00Z");
			expect(
				await detectTournament(db.pool, 2026, now, await leagueIdOf(db.pool)),
			).toBe("apertura");
			expect(
				await detectTournament(
					db.pool,
					2026,
					now,
					await leagueIdOf(db.pool, "liga-falsa"),
				),
			).toBe("clausura");
		});
	},
);
