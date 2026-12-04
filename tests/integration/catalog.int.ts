import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { COMPETITIONS } from "@/lib/competitions";
import { createTestDb, DB_URL, type TestDb } from "./db-helper";

describe.skipIf(!DB_URL)("paridad catalogo <-> base sembrada", () => {
	let db: TestDb;
	beforeAll(async () => {
		db = await createTestDb();
	});
	afterAll(async () => {
		await db?.drop();
	});

	it("cada competencia del catalogo existe en leagues(scope, slug)", async () => {
		for (const c of COMPETITIONS) {
			const { rows } = await db.pool.query(
				`SELECT id FROM leagues WHERE scope = $1 AND slug = $2`,
				[c.scope, c.leagueSlug],
			);
			expect(
				rows,
				`falta leagues(${c.scope}, ${c.leagueSlug}) en el seed`,
			).toHaveLength(1);
		}
	});

	it("las competencias 'live' tienen temporada actual", async () => {
		await db.pool.query(`UPDATE seasons SET is_current = (name = '2026')`);
		for (const c of COMPETITIONS.filter((x) => x.status === "live")) {
			const { rows } = await db.pool.query(
				`SELECT 1 FROM seasons s JOIN leagues l ON l.id = s.league_id
				  WHERE l.scope = $1 AND l.slug = $2 AND s.is_current`,
				[c.scope, c.leagueSlug],
			);
			expect(rows.length).toBeGreaterThan(0);
		}
	});
});
