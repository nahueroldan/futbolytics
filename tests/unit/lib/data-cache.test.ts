import { beforeEach, describe, expect, it, vi } from "vitest";

const { queryMock } = vi.hoisted(() => ({ queryMock: vi.fn() }));
vi.mock("@/lib/db", () => ({ query: queryMock }));

import { COMPETITIONS } from "@/lib/competitions";
import {
	cacheBypassed,
	cacheKeyParts,
	hashIds,
	readCached,
	readCachedByComp,
	readCachedGlobal,
} from "@/lib/data/cache";
import { getLastSuccessfulSync } from "@/lib/data/sync";
import { cacheCalls, resetCacheStub } from "../../helpers/next-cache-stub";

beforeEach(() => {
	resetCacheStub();
	queryMock.mockReset();
	vi.unstubAllEnvs();
});

describe("claves de cache", () => {
	it("serializan cada argumento: distinguen string de numero y undefined", () => {
		expect(
			cacheKeyParts("x", ["ar/liga-profesional", 1, "1", undefined]),
		).toEqual(["data", "x", '"ar/liga-profesional"', "1", '"1"', "undefined"]);
	});

	it("hashIds no depende del orden y distingue listas", () => {
		expect(hashIds(["b", "a"])).toBe(hashIds(["a", "b"]));
		expect(hashIds(["a"])).not.toBe(hashIds(["a", "b"]));
		expect(hashIds(["a"])).toMatch(/^[0-9a-f]{16}$/);
	});
});

describe("readCached*", () => {
	it("readCachedByComp pone el tag comp:<clave>, el respaldo de 24 h y la clave con compKey y argumentos", async () => {
		const out = await readCachedByComp(
			"algo",
			"ar/liga-profesional",
			[3, "a"],
			async () => 7,
		);
		expect(out).toBe(7);
		expect(cacheCalls).toEqual([
			{
				keyParts: ["data", "algo", '"ar/liga-profesional"', "3", '"a"'],
				tags: ["comp:ar/liga-profesional"],
				revalidate: 86_400,
			},
		]);
	});

	it("una competencia fuera del catalogo no se cachea (sin tags arbitrarios)", async () => {
		expect(
			await readCachedByComp("algo", "zz/inventada", [], async () => 1),
		).toBe(1);
		expect(cacheCalls).toHaveLength(0);
	});

	it("readCachedGlobal lleva teams y las competencias live, y solo cachea con el catalogo real", async () => {
		await readCachedGlobal("t", COMPETITIONS, [], async () => 1);
		expect(cacheCalls[0].tags).toEqual([
			"teams",
			"comp:ar/liga-profesional",
			"comp:conmebol/libertadores",
			"comp:ar/primera-nacional",
			"comp:ar/primera-b",
			"comp:ar/copa-argentina",
			"comp:ar/supercopa-argentina",
			"comp:ar/trofeo-de-campeones",
		]);
		resetCacheStub();
		await readCachedGlobal("t", [...COMPETITIONS], [], async () => 1);
		expect(cacheCalls).toHaveLength(0);
	});

	it("si la lectura lanza, el error se propaga", async () => {
		await expect(
			readCached("e", [], ["teams"], async () => {
				throw new Error("base caida");
			}),
		).rejects.toThrow("base caida");
	});

	it("se saltea en el build sin base real y con DATA_CACHE_DISABLED", () => {
		expect(cacheBypassed()).toBe(false);
		vi.stubEnv("DATA_CACHE_DISABLED", "1");
		expect(cacheBypassed()).toBe(true);
		vi.stubEnv("DATA_CACHE_DISABLED", "");
		vi.stubEnv("NEXT_PHASE", "phase-production-build");
		expect(cacheBypassed()).toBe(true);
		vi.stubEnv("VERCEL", "1");
		expect(cacheBypassed()).toBe(false);
	});
});

describe("lecturas de lib/data", () => {
	it("getLastSuccessfulSync va por el tag de su competencia y devuelve un valor serializable", async () => {
		queryMock.mockResolvedValue({
			data: [{ finished_at: "2026-11-01T10:00:00.000Z" }],
			error: null,
		});
		const v = await getLastSuccessfulSync("ar/liga-profesional");
		expect(v).toBe("2026-11-01T10:00:00.000Z");
		expect(cacheCalls[0].tags).toEqual(["comp:ar/liga-profesional"]);
		expect(JSON.parse(JSON.stringify(v))).toEqual(v);
	});
});
