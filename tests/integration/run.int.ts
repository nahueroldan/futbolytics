import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { HttpClient } from "../../scripts/pipeline/lib/http";
import { type RunDeps, runSync } from "../../scripts/pipeline/run";
import {
	type SourceAdapter,
	SourceError,
	type SourceName,
} from "../../scripts/pipeline/sources/types";
import { fullSnapshot } from "../helpers/snapshot";
import { createTestDb, DB_URL, type TestDb } from "./db-helper";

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

describe.skipIf(!DB_URL)("run (Postgres real, schema temporal)", () => {
	let db: TestDb;
	const deps = (adapters: Record<SourceName, SourceAdapter>): RunDeps => ({
		pool: db.pool,
		http: new HttpClient(),
		adapters,
		env: {},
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
});
