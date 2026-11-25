import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { queryMock, constructed } = vi.hoisted(() => ({
	queryMock: vi.fn(),
	constructed: vi.fn(),
}));

vi.mock("pg", () => ({
	Pool: class {
		query = queryMock;
		on = vi.fn();
		constructor(config: unknown) {
			constructed(config);
		}
	},
	types: { getTypeParser: vi.fn(() => (v: string) => v) },
}));

type DbModule = typeof import("@/lib/db");

async function loadDb(): Promise<DbModule> {
	return import("@/lib/db");
}

describe("lib/db", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		vi.resetModules();
		delete (globalThis as { __futbolyticsPool?: unknown }).__futbolyticsPool;
		vi.stubEnv("DATABASE_URL", "postgres://user:pass@localhost:5432/test");
	});

	afterEach(() => {
		vi.unstubAllEnvs();
	});

	describe("getPool", () => {
		it("creates a pool from DATABASE_URL with a low max", async () => {
			const { getPool } = await loadDb();
			getPool();
			expect(constructed).toHaveBeenCalledWith(
				expect.objectContaining({
					connectionString: "postgres://user:pass@localhost:5432/test",
					max: 5,
				}),
			);
		});

		it("returns the same singleton on repeated calls", async () => {
			const { getPool } = await loadDb();
			expect(getPool()).toBe(getPool());
			expect(constructed).toHaveBeenCalledTimes(1);
		});

		it("reuses the pool across module reloads via globalThis", async () => {
			const first = (await loadDb()).getPool();
			vi.resetModules();
			const second = (await loadDb()).getPool();
			expect(second).toBe(first);
			expect(constructed).toHaveBeenCalledTimes(1);
		});

		it("throws a clear error when DATABASE_URL is missing", async () => {
			vi.stubEnv("DATABASE_URL", "");
			const { getPool } = await loadDb();
			expect(() => getPool()).toThrow(/DATABASE_URL/);
		});
	});

	describe("query", () => {
		it("returns rows as data with parameters passed through", async () => {
			queryMock.mockResolvedValue({ rows: [{ id: 1 }] });
			const { query } = await loadDb();
			const result = await query("SELECT * FROM t WHERE id = $1", [1]);
			expect(queryMock).toHaveBeenCalledWith(
				"SELECT * FROM t WHERE id = $1",
				[1],
			);
			expect(result).toEqual({ data: [{ id: 1 }], error: null });
		});

		it("captures failures in error instead of throwing", async () => {
			queryMock.mockRejectedValue(new Error("boom"));
			const { query } = await loadDb();
			const result = await query("SELECT 1");
			expect(result.data).toBeNull();
			expect(result.error?.message).toBe("boom");
		});

		it("captures a missing DATABASE_URL in error", async () => {
			vi.stubEnv("DATABASE_URL", "");
			const { query } = await loadDb();
			const result = await query("SELECT 1");
			expect(result.error?.message).toMatch(/DATABASE_URL/);
		});
	});

	describe("queryOne", () => {
		it("returns the single row", async () => {
			queryMock.mockResolvedValue({ rows: [{ id: "a" }] });
			const { queryOne } = await loadDb();
			expect(await queryOne("SELECT 1")).toEqual({
				data: { id: "a" },
				error: null,
			});
		});

		it("returns a PGRST116 error when there is no row", async () => {
			queryMock.mockResolvedValue({ rows: [] });
			const { queryOne } = await loadDb();
			const result = await queryOne("SELECT 1");
			expect(result.data).toBeNull();
			expect(result.error?.code).toBe("PGRST116");
		});

		it("returns a PGRST116 error when there are several rows", async () => {
			queryMock.mockResolvedValue({ rows: [{ id: 1 }, { id: 2 }] });
			const { queryOne } = await loadDb();
			const result = await queryOne("SELECT 1");
			expect(result.data).toBeNull();
			expect(result.error?.code).toBe("PGRST116");
		});

		it("propagates query errors", async () => {
			queryMock.mockRejectedValue(new Error("db down"));
			const { queryOne } = await loadDb();
			const result = await queryOne("SELECT 1");
			expect(result.error?.message).toBe("db down");
			expect(result.error?.code).toBeUndefined();
		});
	});

	describe("queryPaged", () => {
		it("returns rows plus a numeric count", async () => {
			queryMock
				.mockResolvedValueOnce({ rows: [{ id: 1 }] })
				.mockResolvedValueOnce({ rows: [{ count: "42" }] });
			const { queryPaged } = await loadDb();
			const result = await queryPaged("SELECT *", [], "SELECT COUNT(*)", []);
			expect(result).toEqual({ data: [{ id: 1 }], error: null, count: 42 });
		});

		it("returns the error when a query fails", async () => {
			queryMock
				.mockResolvedValueOnce({ rows: [] })
				.mockRejectedValueOnce(new Error("count failed"));
			const { queryPaged } = await loadDb();
			const result = await queryPaged("SELECT *", [], "SELECT COUNT(*)", []);
			expect(result.data).toBeNull();
			expect(result.error?.message).toBe("count failed");
		});
	});

	describe("jsonObject", () => {
		it("builds a nullable json_build_object fragment", async () => {
			const { jsonObject } = await loadDb();
			expect(jsonObject("t", ["id", "name"])).toBe(
				"CASE WHEN t.id IS NULL THEN NULL ELSE json_build_object('id', t.id, 'name', t.name) END",
			);
		});
	});
});
