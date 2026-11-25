import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { withTransaction } from "../../scripts/pipeline/lib/db";
import type { SourceSnapshot } from "../../scripts/pipeline/sources/types";
import { applySnapshot, type WritePolicy } from "../../scripts/pipeline/write";
import { fullSnapshot } from "../helpers/snapshot";
import {
	addPromiedosMappings,
	createTestDb,
	DB_URL,
	type TestDb,
} from "./db-helper";

describe.skipIf(!DB_URL)("write (Postgres real, schema temporal)", () => {
	let db: TestDb;
	const apply = (snap: SourceSnapshot, policy: WritePolicy = "primary") =>
		withTransaction(db.pool, (c) =>
			applySnapshot(c, snap, { policy, seasonYear: 2026 }),
		);
	const count = async (sql: string) =>
		Number((await db.pool.query(sql)).rows[0].count);

	beforeAll(async () => {
		db = await createTestDb();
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
