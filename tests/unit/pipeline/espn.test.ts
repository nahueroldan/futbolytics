import { describe, expect, it } from "vitest";
import { HttpClient } from "../../../scripts/pipeline/lib/http";
import {
	espnAdapter,
	normalizeScoreboard,
	normalizeStandings,
	phaseFromEspnSlug,
} from "../../../scripts/pipeline/sources/espn";
import {
	espnScoreboardSchema,
	espnStandingsSchema,
} from "../../../scripts/pipeline/sources/espn.schema";
import { SourceError } from "../../../scripts/pipeline/sources/types";
import { loadFixture } from "./helpers";

const scoreboard = () =>
	espnScoreboardSchema.parse(loadFixture("espn-scoreboard-2026.json"));

describe("espn: parse y normalizacion de la captura real", () => {
	it("normaliza los 7 eventos de la captura", () => {
		const warnings: string[] = [];
		const fixtures = normalizeScoreboard(scoreboard(), warnings);
		expect(fixtures).toHaveLength(7);
		for (const f of fixtures) expect(f.kickoffUtc).toMatch(/Z$/);
	});

	it("H1: un 0-0 terminado conserva 0 y 0 (no null)", () => {
		const fixtures = normalizeScoreboard(scoreboard(), []);
		const zero = fixtures.find((f) => f.homeScore === 0 && f.awayScore === 0);
		expect(zero).toBeDefined();
		expect(zero?.status).toBe("finished");
		expect(zero?.phaseHint).toBe("apertura");
	});

	it("los partidos programados no tienen score aunque ESPN mande '0'", () => {
		const fixtures = normalizeScoreboard(scoreboard(), []);
		const scheduled = fixtures.filter((f) => f.status === "scheduled");
		expect(scheduled).toHaveLength(2);
		for (const f of scheduled) {
			expect(f.homeScore).toBeNull();
			expect(f.awayScore).toBeNull();
		}
	});

	it("define local/visitante, kickoff UTC y fase del River-Boca", () => {
		const f = normalizeScoreboard(scoreboard(), []).find(
			(x) => x.externalId === "401841658",
		);
		expect(f).toMatchObject({
			homeTeamExtId: "5", // Boca (local)
			awayTeamExtId: "16", // River
			kickoffUtc: "2026-11-01T18:00:00.000Z",
			phaseHint: "clausura",
			status: "finished",
		});
	});

	it("playoffs: fase y ronda desde el slug; penales cuentan como finished", () => {
		const fixtures = normalizeScoreboard(scoreboard(), []);
		const pen = fixtures.find(
			(f) => f.phaseHint?.endsWith("-playoffs") && f.status === "finished",
		);
		expect(pen).toBeDefined();
		expect(phaseFromEspnSlug("clausura---quarterfinals")).toEqual({
			phase: "clausura-playoffs",
			stage: 2,
		});
		expect(phaseFromEspnSlug("apertura---final")).toEqual({
			phase: "apertura-playoffs",
			stage: 4,
		});
		expect(phaseFromEspnSlug("otra-cosa")).toBeNull();
	});

	it("claves nuevas generan warning, no fallo", () => {
		const data = loadFixture<Record<string, unknown>>(
			"espn-scoreboard-2026.json",
		) as {
			events: Array<Record<string, unknown>>;
		};
		data.events[0].campoNuevo = 1;
		const warnings: string[] = [];
		normalizeScoreboard(espnScoreboardSchema.parse(data), warnings);
		expect(warnings.join("\n")).toContain("events[].campoNuevo");
	});

	it("un finished sin score numerico no pasa la normalizacion", () => {
		const data = loadFixture("espn-scoreboard-2026.json") as {
			events: Array<{
				competitions: Array<{ competitors: Array<{ score: string }> }>;
			}>;
		};
		data.events[0].competitions[0].competitors[0].score = "";
		expect(() =>
			normalizeScoreboard(espnScoreboardSchema.parse(data), []),
		).toThrow();
	});

	it("normaliza standings con zonas A/B", () => {
		const rows = normalizeStandings(
			espnStandingsSchema.parse(
				loadFixture("espn-standings-apertura-2026.json"),
			),
			"apertura",
		);
		expect(rows).toHaveLength(30);
		expect(new Set(rows.map((r) => r.group))).toEqual(new Set(["A", "B"]));
		const boca = rows.find((r) => r.teamExtId === "5");
		expect(boca).toMatchObject({
			group: "A",
			played: 16,
			phaseHint: "apertura",
		});
	});
});

describe("espn adapter", () => {
	const fakeHttp = (payload: unknown) =>
		new HttpClient({
			fetchImpl: (async () =>
				new Response(JSON.stringify(payload), { status: 200 })) as typeof fetch,
			sleep: async () => undefined,
		});
	const ctx = (payload: unknown) => ({
		http: fakeHttp(payload),
		seasonYear: 2026,
		withStandings: false,
		now: new Date("2026-11-25T12:00:00Z"),
	});

	it("snapshot valido", async () => {
		const snap = await espnAdapter.fetchSnapshot(
			ctx(loadFixture("espn-scoreboard-2026.json")),
		);
		expect(snap.source).toBe("espn");
		expect(snap.fixtures).toHaveLength(7);
		expect(snap.raw).toHaveLength(1);
	});

	it("payload invalido: schema_error con el crudo y los primeros issues", async () => {
		const bad = { events: [{ id: 1 }] };
		const err = await espnAdapter.fetchSnapshot(ctx(bad)).catch((e) => e);
		expect(err).toBeInstanceOf(SourceError);
		expect(err.kind).toBe("schema_error");
		expect(err.raw).toEqual(bad);
		expect(err.issues.length).toBeGreaterThan(0);
		expect(err.issues.length).toBeLessThanOrEqual(5);
	});
});
