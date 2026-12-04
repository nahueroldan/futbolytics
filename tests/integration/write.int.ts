import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { withTransaction } from "../../scripts/pipeline/lib/db";
import type { SourceSnapshot } from "../../scripts/pipeline/sources/types";
import { applySnapshot, type WritePolicy } from "../../scripts/pipeline/write";
import { fullSnapshot } from "../helpers/snapshot";
import {
	addPromiedosMappings,
	createTestDb,
	DB_URL,
	leagueIdOf,
	type TestDb,
} from "./db-helper";

describe.skipIf(!DB_URL)("write (Postgres real, schema temporal)", () => {
	let db: TestDb;
	let leagueId: string;
	const apply = (snap: SourceSnapshot, policy: WritePolicy = "primary") =>
		withTransaction(db.pool, (c) =>
			applySnapshot(c, snap, { policy, seasonYear: 2026, leagueId }),
		);
	const count = async (sql: string) =>
		Number((await db.pool.query(sql)).rows[0].count);

	beforeAll(async () => {
		db = await createTestDb();
		leagueId = await leagueIdOf(db.pool);
		await addPromiedosMappings(db.pool);
	});
	afterAll(async () => {
		await db?.drop();
	});

	it("inserta, guarda 0-0 como 0 y llena zonas", async () => {
		const r = await apply(fullSnapshot("espn"));
		expect(r).toMatchObject({ inserted: 15, updated: 0, conflicts: 0 });
		expect(
			await count(
				`SELECT count(*) FROM fixtures WHERE home_score = 0 AND away_score = 0`,
			),
		).toBe(5);
		expect(
			await count(
				`SELECT count(*) FROM fixtures WHERE status = 'finished' AND (home_score IS NULL OR away_score IS NULL)`,
			),
		).toBe(0);
		expect(await count(`SELECT count(*) FROM team_phase_groups`)).toBe(30);
		expect(
			await count(
				`SELECT count(*) FROM source_mappings WHERE entity_type = 'fixture'`,
			),
		).toBe(15);
	});

	it("idempotente: aplicar dos veces el mismo snapshot da 0 cambios", async () => {
		const r = await apply(fullSnapshot("espn"));
		expect(r).toMatchObject({
			inserted: 0,
			updated: 0,
			unchanged: 15,
			mappingsWritten: 0,
			groupsWritten: 0,
		});
		expect(await count(`SELECT count(*) FROM fixtures`)).toBe(15);
	});

	it("reprogramacion: actualiza match_date del mismo registro", async () => {
		// Un partido aun no jugado (scheduled) que la fuente mueve de fecha.
		const base = fullSnapshot("espn");
		base.fixtures[3] = {
			...base.fixtures[3],
			status: "scheduled",
			homeScore: null,
			awayScore: null,
		};
		await db.pool.query(`DELETE FROM fixtures`);
		await db.pool.query(
			`DELETE FROM source_mappings WHERE entity_type = 'fixture'`,
		);
		await apply(base);
		const ext = base.fixtures[3].externalId;
		const idOf = async () =>
			(
				await db.pool.query(
					`SELECT f.id, f.match_date FROM fixtures f JOIN source_mappings m ON m.internal_id = f.id AND m.external_id = $1`,
					[ext],
				)
			).rows[0];
		const before = await idOf();

		const moved = structuredClone(base);
		moved.fixtures[3].kickoffUtc = "2026-03-01T20:00:00.000Z";
		moved.fixtures[3].status = "postponed";
		const r = await apply(moved);
		expect(r.updated).toBe(1);
		const after = await idOf();
		expect(after.id).toBe(before.id);
		expect(after.match_date.toISOString()).toBe("2026-03-01T20:00:00.000Z");
		expect(await count(`SELECT count(*) FROM fixtures`)).toBe(15);
		// Se vuelve al estado base para los tests siguientes.
		await apply(fullSnapshot("espn"));
	});

	it("un partido finished nunca vuelve a scheduled", async () => {
		await apply(fullSnapshot("espn")); // vuelve al estado base
		const snap = fullSnapshot("espn");
		snap.fixtures[5] = {
			...snap.fixtures[5],
			status: "scheduled",
			homeScore: null,
			awayScore: null,
		};
		const target = snap.fixtures[5];
		const r = await apply(snap);
		expect(r.updated).toBe(0);
		const row = (
			await db.pool.query(
				`SELECT f.status, f.home_score FROM fixtures f JOIN source_mappings m ON m.internal_id = f.id AND m.external_id = $1`,
				[target.externalId],
			)
		).rows[0];
		expect(row.status).toBe("finished");
		expect(row.home_score).not.toBeNull();
	});

	it("score finished distinto entre fuentes: no sobrescribe y registra score_conflict", async () => {
		const pm = fullSnapshot("promiedos");
		pm.fixtures[1] = { ...pm.fixtures[1], homeScore: 9, awayScore: 9 };
		const before = (
			await db.pool.query(
				`SELECT home_score FROM fixtures f JOIN source_mappings m ON m.internal_id = f.id AND m.external_id = 'espn-fx-1'`,
			)
		).rows[0];
		const r = await apply(pm, "primary");
		expect(r.conflicts).toBe(1);
		const after = (
			await db.pool.query(
				`SELECT home_score FROM fixtures f JOIN source_mappings m ON m.internal_id = f.id AND m.external_id = 'espn-fx-1'`,
			)
		).rows[0];
		expect(after.home_score).toBe(before.home_score);
		expect(
			await count(
				`SELECT count(*) FROM data_quality_issues WHERE kind = 'score_conflict' AND resolved_at IS NULL`,
			),
		).toBe(1);
	});

	it("equipo sin mapping: no se crea, se registra unmapped_team y se omite el partido", async () => {
		const teamsBefore = await count(`SELECT count(*) FROM teams`);
		const snap = fullSnapshot("espn");
		snap.fixtures.push({
			...snap.fixtures[0],
			externalId: "x1",
			homeTeamExtId: "999999",
			phaseHint: "clausura",
		});
		const r = await apply(snap);
		expect(r.skippedInvalid).toBe(1);
		expect(await count(`SELECT count(*) FROM teams`)).toBe(teamsBefore);
		expect(
			await count(
				`SELECT count(*) FROM data_quality_issues WHERE kind = 'unmapped_team' AND entity_id = 'espn:999999'`,
			),
		).toBe(1);
		expect(await count(`SELECT count(*) FROM fixtures`)).toBe(15);
	});

	it("update-only no crea partidos nuevos", async () => {
		const snap = fullSnapshot("espn");
		snap.fixtures.push({
			...snap.fixtures[0],
			externalId: "nuevo",
			phaseHint: "clausura",
		});
		const r = await apply(snap, "update-only");
		expect(r.skippedNew).toBe(1);
		expect(r.inserted).toBe(0);
		expect(await count(`SELECT count(*) FROM fixtures`)).toBe(15);
	});

	describe("identidad por mapping y fechas", () => {
		const baseScheduled = () => {
			const snap = fullSnapshot("espn");
			snap.fixtures[3] = {
				...snap.fixtures[3],
				status: "scheduled",
				homeScore: null,
				awayScore: null,
			};
			return snap;
		};
		const reset = async () => {
			await db.pool.query(`DELETE FROM fixtures`);
			await db.pool.query(
				`DELETE FROM source_mappings WHERE entity_type = 'fixture'`,
			);
		};
		const fixtureOf = async (ext: string) =>
			(
				await db.pool.query(
					`SELECT f.id, f.round, f.match_date, f.status, th.external_id AS home_ext, ta.external_id AS away_ext
					   FROM fixtures f
					   JOIN source_mappings m ON m.internal_id = f.id AND m.external_id = $1 AND m.entity_type = 'fixture'
					   JOIN source_mappings th ON th.internal_id = f.home_team_id AND th.entity_type = 'team' AND th.source = 'espn'
					   JOIN source_mappings ta ON ta.internal_id = f.away_team_id AND ta.entity_type = 'team' AND ta.source = 'espn'`,
					[ext],
				)
			).rows[0];

		it("localia invertida con el mismo externalId: 0 inserciones y 15 partidos por fecha", async () => {
			await reset();
			await apply(fullSnapshot("espn"));
			const before = await fixtureOf("espn-fx-2");
			const inverted = fullSnapshot("espn");
			const f = inverted.fixtures[2];
			[f.homeTeamExtId, f.awayTeamExtId] = [f.awayTeamExtId, f.homeTeamExtId];
			[f.homeScore, f.awayScore] = [f.awayScore, f.homeScore];
			const r = await apply(inverted);
			expect(r).toMatchObject({ inserted: 0, updated: 1, conflicts: 0 });
			expect(await count(`SELECT count(*) FROM fixtures`)).toBe(15);
			const perRound = (
				await db.pool.query(
					`SELECT round, count(*)::int AS n FROM fixtures GROUP BY round`,
				)
			).rows;
			expect(perRound).toEqual([{ round: 1, n: 15 }]);
			const after = await fixtureOf("espn-fx-2");
			expect(after.id).toBe(before.id);
			expect(after.home_ext).toBe(before.away_ext);
			expect(after.away_ext).toBe(before.home_ext);
			// update-only tambien corrige la orientacion; verify-only solo la registra.
			expect((await apply(fullSnapshot("espn"), "update-only")).updated).toBe(
				1,
			);
			expect(await count(`SELECT count(*) FROM fixtures`)).toBe(15);
			const v = await apply(inverted, "verify-only");
			expect(v.conflicts).toBe(1);
			expect(
				await count(
					`SELECT count(*) FROM data_quality_issues WHERE kind = 'orientation_conflict' AND resolved_at IS NULL`,
				),
			).toBe(1);
		});

		it("update-only corrige horario y fecha (round) de partidos existentes, sin crear", async () => {
			await reset();
			await apply(baseScheduled());
			const before = await fixtureOf("espn-fx-3");
			const moved = baseScheduled();
			moved.fixtures[3].kickoffUtc = "2026-03-05T21:30:00.000Z";
			moved.fixtures[3].round = 2;
			const r = await apply(moved, "update-only");
			expect(r).toMatchObject({ inserted: 0, updated: 1, skippedNew: 0 });
			const after = await fixtureOf("espn-fx-3");
			expect(after.id).toBe(before.id);
			expect(after.round).toBe(2);
			expect(after.match_date.toISOString()).toBe("2026-03-05T21:30:00.000Z");
			expect(await count(`SELECT count(*) FROM fixtures`)).toBe(15);
		});

		it("reprogramacion con ESPN primaria: mismo registro, nueva fecha y horario", async () => {
			await reset();
			await apply(baseScheduled(), "primary");
			const before = await fixtureOf("espn-fx-3");
			const moved = baseScheduled();
			moved.fixtures[3].kickoffUtc = "2026-04-01T20:00:00.000Z";
			moved.fixtures[3].round = 5;
			const r = await apply(moved, "primary");
			expect(r).toMatchObject({ inserted: 0, updated: 1 });
			const after = await fixtureOf("espn-fx-3");
			expect(after.id).toBe(before.id);
			expect(after.round).toBe(5);
			expect(after.match_date.toISOString()).toBe("2026-04-01T20:00:00.000Z");
		});
	});

	describe("vistas de posiciones", () => {
		it("v_phase_standings coincide con los puntos y PJ de la fuente; zonas de 15; forma y empates", async () => {
			await db.pool.query(`DELETE FROM fixtures`);
			await db.pool.query(
				`DELETE FROM source_mappings WHERE entity_type = 'fixture'`,
			);
			const snap = fullSnapshot("espn");
			await apply(snap);
			const teamIds = new Map(
				(
					await db.pool.query(
						`SELECT external_id, internal_id FROM source_mappings WHERE source = 'espn' AND entity_type = 'team'`,
					)
				).rows.map((r) => [r.external_id as string, r.internal_id as string]),
			);
			const rows = (
				await db.pool.query(
					`SELECT * FROM v_phase_standings WHERE phase_slug = 'apertura'`,
				)
			).rows;
			expect(rows).toHaveLength(30);
			for (const group of ["A", "B"])
				expect(rows.filter((r) => r.group_name === group)).toHaveLength(15);
			for (const s of snap.standings) {
				const row = rows.find((r) => r.team_id === teamIds.get(s.teamExtId));
				expect(row, s.teamExtId).toBeDefined();
				expect(row.points).toBe(s.points);
				expect(row.played).toBe(s.played);
				expect(row.goals_for).toBe(s.goalsFor);
				expect(row.goals_against).toBe(s.goalsAgainst);
				expect(row.goal_difference).toBe(
					(s.goalsFor ?? 0) - (s.goalsAgainst ?? 0),
				);
				expect(row.form).toHaveLength(1);
			}
			// Los 0-0 dejan equipos igualados en puntos, DG y GF dentro de la zona.
			expect(rows.some((r) => r.tie_unresolved)).toBe(true);
			const winner = rows.find(
				(r) => r.points === 3 && r.goal_difference === 1,
			);
			expect(winner.position).toBe(1);
			expect(winner.form).toEqual(["W"]);
		});

		it("aplica point_adjustments de la fase (applies_to 'phase') y de la tabla anual", async () => {
			const row = (
				await db.pool.query(
					`SELECT team_id, phase_id, season_id, points FROM v_phase_standings
					  WHERE phase_slug = 'apertura' AND points = 3 LIMIT 1`,
				)
			).rows[0];
			await db.pool.query(
				`INSERT INTO point_adjustments (team_id, season_id, phase_id, points, applies_to, reason)
				 VALUES ($1, $2, $3, -2, ARRAY['phase'], 'sancion de prueba')`,
				[row.team_id, row.season_id, row.phase_id],
			);
			const phase = (
				await db.pool.query(
					`SELECT points, base_points, adjustment_points FROM v_phase_standings WHERE phase_id = $1 AND team_id = $2`,
					[row.phase_id, row.team_id],
				)
			).rows[0];
			expect(phase).toEqual({
				points: 1,
				base_points: 3,
				adjustment_points: -2,
			});
			const annual = (
				await db.pool.query(
					`SELECT points FROM v_annual_standings WHERE season_id = $1 AND team_id = $2`,
					[row.season_id, row.team_id],
				)
			).rows[0];
			expect(annual.points).toBe(1);
			await db.pool.query(
				`INSERT INTO point_adjustments (team_id, season_id, points, applies_to, reason)
				 VALUES ($1, $2, -1, ARRAY['annual'], 'ajuste anual de prueba')`,
				[row.team_id, row.season_id],
			);
			expect(
				(
					await db.pool.query(
						`SELECT points FROM v_annual_standings WHERE season_id = $1 AND team_id = $2`,
						[row.season_id, row.team_id],
					)
				).rows[0].points,
			).toBe(0);
			await db.pool.query(`DELETE FROM point_adjustments`);
		});

		it("v_annual_standings suma solo las fases con counts_for_annual", async () => {
			const total = (
				await db.pool.query(
					`SELECT sum(points)::int AS p, sum(played)::int AS n FROM v_annual_standings`,
				)
			).rows[0];
			const phases = (
				await db.pool.query(
					`SELECT sum(points)::int AS p, sum(played)::int AS n FROM v_phase_standings`,
				)
			).rows[0];
			expect(total).toEqual(phases);
			await db.pool.query(
				`UPDATE season_phases SET counts_for_annual = false WHERE slug = 'apertura'`,
			);
			expect(
				Number(
					(await db.pool.query(`SELECT count(*) FROM v_annual_standings`))
						.rows[0].count,
				),
			).toBe(0);
			await db.pool.query(
				`UPDATE season_phases SET counts_for_annual = true WHERE slug = 'apertura'`,
			);
		});
	});

	it("un error SQL aborta y hace ROLLBACK de todo el snapshot", async () => {
		const before = await count(`SELECT count(*) FROM fixtures`);
		const snap = fullSnapshot("espn");
		snap.fixtures.push({
			...snap.fixtures[0],
			externalId: "cl",
			phaseHint: "clausura",
			round: 2,
		});
		await db.pool.query(
			`ALTER TABLE team_phase_groups RENAME TO team_phase_groups_x`,
		);
		try {
			await expect(apply(snap)).rejects.toThrow(/team_phase_groups/);
		} finally {
			await db.pool.query(
				`ALTER TABLE team_phase_groups_x RENAME TO team_phase_groups`,
			);
		}
		expect(await count(`SELECT count(*) FROM fixtures`)).toBe(before);
	});
});
