import { readFileSync } from "node:fs";
import path from "node:path";
import type { Pool } from "pg";
import { describe, expect, it } from "vitest";
import {
	backfillSeasonTotals,
	compareTotals,
	parseBackfillArgs,
	sumScoreboard,
	sumStandings,
	TotalsMismatchError,
} from "../../../scripts/pipeline/backfill-totals";
import { AR_LIGA_PROFESIONAL } from "../../../scripts/pipeline/profiles/ar-liga-profesional";
import { scoreboardYearMismatch } from "../../../scripts/pipeline/sources/espn";
import {
	type EspnScoreboard,
	espnScoreboardSchema,
} from "../../../scripts/pipeline/sources/espn.schema";
import { loadFixture } from "./helpers";

const sb = (year: 2024 | 2025) =>
	espnScoreboardSchema.parse(loadFixture(`espn-scoreboard-${year}.json`));
const sb2026 = () =>
	espnScoreboardSchema.parse(loadFixture("espn-scoreboard-2026-completo.json"));
const st2024 = () => [loadFixture("espn-standings-2024.json")];
const st2025 = () => [
	loadFixture("espn-standings-2025-apertura.json"),
	loadFixture("espn-standings-2025-clausura.json"),
];
const st2026 = () => [
	loadFixture("espn-standings-2026-apertura.json"),
	loadFixture("espn-standings-2026-clausura.json"),
];
const cfg = AR_LIGA_PROFESIONAL.relegationTotals ?? {};

describe("backfill de totales: capturas reales de ESPN", () => {
	it("2024: 28 equipos con 27 PJ y la tabla coincide con la suma de partidos", () => {
		const standings = sumStandings(st2024(), 2024);
		expect(standings.size).toBe(28);
		for (const t of standings.values()) expect(t.played).toBe(27);
		// Velez: 14 G, 9 E => 51 pts (captura real).
		expect(standings.get("21")).toMatchObject({ points: 51, played: 27 });
		const games = sumScoreboard(sb(2024), 2024, cfg[2024].scoreboardSlugs);
		expect(compareTotals(standings, games)).toEqual([]);
	});

	it("2025: Apertura + Clausura suman 32 PJ por equipo y coinciden con los partidos; los playoffs no cuentan", () => {
		const standings = sumStandings(st2025(), 2025);
		expect(standings.size).toBe(30);
		for (const t of standings.values()) expect(t.played).toBe(32);
		const games = sumScoreboard(sb(2025), 2025, cfg[2025].scoreboardSlugs);
		expect(compareTotals(standings, games)).toEqual([]);
		// Con los playoffs el total de PJ cambiaria: el filtro por slug los deja afuera.
		const all = sumScoreboard(sb(2025), 2025, [
			...cfg[2025].scoreboardSlugs,
			"apertura---final",
			"clausura---final",
		]);
		expect(compareTotals(standings, all).length).toBeGreaterThan(0);
	});

	it("2026 (pase a 2027): Apertura (type 1) + Clausura (type 6) suman 32 PJ por equipo y coinciden con los partidos; los playoffs no cuentan", () => {
		expect(cfg[2026].standingsTypes).toEqual([1, 6]);
		const standings = sumStandings(st2026(), 2026);
		expect(standings.size).toBe(30);
		for (const t of standings.values()) expect(t.played).toBe(32);
		const games = sumScoreboard(sb2026(), 2026, cfg[2026].scoreboardSlugs);
		expect(compareTotals(standings, games)).toEqual([]);
		// Con los playoffs (octavos a final) el total de PJ cambiaria: el filtro por slug los deja afuera.
		const all = sumScoreboard(sb2026(), 2026, [
			...cfg[2026].scoreboardSlugs,
			"apertura---round-of-16",
			"clausura---final",
		]);
		expect(compareTotals(standings, all).length).toBeGreaterThan(0);
	});

	it("2026: una tabla de otro anio se rechaza y una discrepancia con los partidos aborta", () => {
		expect(() => sumStandings(st2025(), 2026)).toThrow(/2025/);
		const standings = sumStandings(st2026(), 2026);
		const [first] = standings.values();
		first.points += 1;
		const games = sumScoreboard(sb2026(), 2026, cfg[2026].scoreboardSlugs);
		expect(compareTotals(standings, games)).toHaveLength(1);
	});

	it("incluye a Godoy Cruz (2024 y 2025) y San Martin SJ (2025), que no estan en la LPF 2026", () => {
		expect(sumStandings(st2024(), 2024).has("6756")).toBe(true);
		const s25 = sumStandings(st2025(), 2025);
		expect(s25.has("6756")).toBe(true);
		expect(s25.has("7845")).toBe(true);
		expect(sumStandings(st2024(), 2024).has("7845")).toBe(false);
	});

	it("detecta una discrepancia entre la tabla y los partidos", () => {
		const standings = sumStandings(st2024(), 2024);
		const velez = standings.get("21");
		if (!velez) throw new Error("falta Velez en la captura");
		velez.points += 1;
		const games = sumScoreboard(sb(2024), 2024, cfg[2024].scoreboardSlugs);
		const d = compareTotals(standings, games);
		expect(d).toHaveLength(1);
		expect(d[0]).toContain("Vélez");
	});

	it("rechaza una tabla de otro anio y una tabla con un equipo repetido", () => {
		expect(() => sumStandings(st2024(), 2025)).toThrow(/2024/);
		const dup = structuredClone(
			loadFixture<{
				children: { standings: { entries: unknown[] } }[];
			}>("espn-standings-2024.json"),
		);
		dup.children[0].standings.entries.push(
			dup.children[0].standings.entries[0],
		);
		expect(() => sumStandings([dup], 2024)).toThrow(/repetido/);
	});

	it("rechaza una tabla sin puntos en vez de asumir 0", () => {
		const bad = structuredClone(
			loadFixture<{
				children: {
					standings: { entries: { stats: { name: string }[] }[] };
				}[];
			}>("espn-standings-2024.json"),
		);
		bad.children[0].standings.entries[0].stats =
			bad.children[0].standings.entries[0].stats.filter(
				(s) => s.name !== "points",
			);
		expect(() => sumStandings([bad], 2024)).toThrow(/points/);
	});
});

describe("espn: validacion del anio del scoreboard", () => {
	it("scoreboard?dates=2024 trae leagues[0].season.year = 2026 pero los eventos son de 2024: es valido", () => {
		const data = sb(2024);
		expect(data.leagues[0].season.year).toBe(2026);
		expect(scoreboardYearMismatch(data, 2024)).toBeNull();
		expect(scoreboardYearMismatch(data, 2026)).toMatch(/2024/);
	});

	it("sin eventos usa el anio de leagues[0]", () => {
		const empty: EspnScoreboard = { ...sb(2024), events: [] };
		expect(scoreboardYearMismatch(empty, 2026)).toBeNull();
		expect(scoreboardYearMismatch(empty, 2024)).toMatch(/difiere/);
	});

	it("sumScoreboard falla si los eventos no son de la temporada pedida", () => {
		expect(() => sumScoreboard(sb(2024), 2025, [])).toThrow(/2024/);
	});
});

describe("backfillSeasonTotals: aborta antes de escribir", () => {
	const noDb = {
		connect: () => {
			throw new Error("no debe tocar la base");
		},
	} as unknown as Pool;
	const http = (st: unknown[], board: unknown) => ({
		calls: [] as string[],
		async getJson(_source: string, url: string) {
			this.calls.push(url);
			return url.includes("scoreboard") ? board : st.shift();
		},
	});

	it("pide las tablas por season type y el scoreboard por anio con el cliente HTTP", async () => {
		const board = sb(2025);
		board.events[0].competitions[0].competitors[0].score = "9";
		const h = http([...st2025()], board);
		await expect(
			backfillSeasonTotals(
				{ pool: noDb, http: h, log: () => undefined },
				AR_LIGA_PROFESIONAL,
				2025,
			),
		).rejects.toBeInstanceOf(TotalsMismatchError);
		expect(h.calls).toEqual([
			"https://site.api.espn.com/apis/v2/sports/soccer/arg.1/standings?season=2025&seasontype=1",
			"https://site.api.espn.com/apis/v2/sports/soccer/arg.1/standings?season=2025&seasontype=6",
			"https://site.api.espn.com/apis/site/v2/sports/soccer/arg.1/scoreboard?dates=2025&limit=1000",
		]);
	});

	it("una temporada sin configuracion falla", async () => {
		await expect(
			backfillSeasonTotals(
				{ pool: noDb, http: http([], {}), log: () => undefined },
				AR_LIGA_PROFESIONAL,
				2023,
			),
		).rejects.toThrow(/2023/);
	});
});

describe("parseBackfillArgs", () => {
	it("acepta un anio configurado o all", () => {
		expect(parseBackfillArgs(["--season=2024"]).seasons).toEqual([2024]);
		expect(parseBackfillArgs(["--season=2026"]).seasons).toEqual([2026]);
		expect(parseBackfillArgs(["--season=all"]).seasons).toEqual([
			2024, 2025, 2026,
		]);
	});
	it("rechaza sin --season, anio no configurado o competencia desconocida", () => {
		expect(() => parseBackfillArgs([])).toThrow(/--season/);
		expect(() => parseBackfillArgs(["--season=2023"])).toThrow(/invalido/);
		expect(() =>
			parseBackfillArgs(["--season=2024", "--competition=x/y"]),
		).toThrow(/competition/);
	});
});

describe("datos de referencia de promedios", () => {
	const root = path.resolve(__dirname, "../../..");
	const read = (f: string) => readFileSync(path.join(root, f), "utf8");
	// Criterio explicito: la migracion 20261206120000 (datos de referencia) y la
	// 20261214120000 (reglas 2026 verificadas, un UPDATE) corren en ese orden en produccion;
	// el seed es las dos juntas, sin `public.`, para bases locales y de prueba.
	const upOf = (f: string) =>
		read(f).split("-- migrate:up")[1].split("-- migrate:down")[0];
	const strip = (s: string) =>
		s
			.replaceAll("public.", "")
			.split("\n")
			.filter((l) => !l.trim().startsWith("--"))
			.join("\n")
			.replace(/\s+/g, " ")
			.trim();
	it("el seed es la migracion de datos de referencia + la de reglas verificadas, sin el prefijo public. (no se separan)", () => {
		const m1 = upOf(
			"db/migrations/20261206120000_promedios_datos_historicos.sql",
		);
		const m2 = upOf(
			"db/migrations/20261214120000_promedios_reglas_verificadas.sql",
		);
		expect(strip(read("db/seeds/lpf-promedios.sql"))).toBe(
			`${strip(m1)} ${strip(m2)}`,
		);
	});
	it("la migracion de reglas verificadas es idempotente, solo toca 2026 y no afirma lo que no tiene articulo", () => {
		const sql = strip(
			upOf("db/migrations/20261214120000_promedios_reglas_verificadas.sql"),
		);
		expect(sql).toMatch(/verified_at IS NULL/);
		expect(sql).toMatch(/s\.name = '2026'/);
		expect(sql).toContain("2026-12-14");
		expect(sql).toContain("art. 93 del Reglamento General AFA");
		expect(sql).toContain("art. 26.2 del Reglamento de la LPF");
		expect(sql).toContain("art. 111 del Reglamento General AFA");
		expect(sql).not.toMatch(
			/cancha neutral|72 horas|alargue|diferencia de gol/i,
		);
	});
});
