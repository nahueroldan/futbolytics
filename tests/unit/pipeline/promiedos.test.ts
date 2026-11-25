import { describe, expect, it } from "vitest";
import { HttpClient } from "../../../scripts/pipeline/lib/http";
import { normalizeScoreboard } from "../../../scripts/pipeline/sources/espn";
import { espnScoreboardSchema } from "../../../scripts/pipeline/sources/espn.schema";
import {
	parsePromiedosKickoff,
	promiedosAdapter,
} from "../../../scripts/pipeline/sources/promiedos";
import { SourceError } from "../../../scripts/pipeline/sources/types";
import { loadFixture } from "./helpers";

const makeCtx = (payload: unknown, extra: Record<string, unknown> = {}) => ({
	http: new HttpClient({
		fetchImpl: (async () =>
			new Response(JSON.stringify(payload), { status: 200 })) as typeof fetch,
		sleep: async () => undefined,
	}),
	seasonYear: 2026,
	withStandings: true,
	now: new Date("2026-11-25T12:00:00Z"),
	...extra,
});

describe("promiedos", () => {
	it("la respuesta real ({}) es schema_error y conserva el crudo", async () => {
		const raw = loadFixture("promiedos-empty-response.json");
		const err = await promiedosAdapter
			.fetchSnapshot(makeCtx(raw))
			.catch((e) => e);
		expect(err).toBeInstanceOf(SourceError);
		expect(err.kind).toBe("schema_error");
		expect(err.raw).toEqual({});
		expect(err.issues.join("\n")).toContain("league");
	});

	it("H2: la hora local argentina se convierte con offset -03:00", () => {
		expect(parsePromiedosKickoff("01-11-2026 15:00")).toBe(
			"2026-11-01T18:00:00.000Z",
		);
		expect(parsePromiedosKickoff("1-2-2026 0:30")).toBe(
			"2026-02-01T03:30:00.000Z",
		);
		expect(() => parsePromiedosKickoff("mañana")).toThrow();
	});

	it("H2: el kickoff de Promiedos coincide con el kickoff UTC real de ESPN del mismo partido", async () => {
		const snap = await promiedosAdapter.fetchSnapshot(
			makeCtx(loadFixture("promiedos-sample.synthetic.json")),
		);
		const espn = normalizeScoreboard(
			espnScoreboardSchema.parse(loadFixture("espn-scoreboard-2026.json")),
			[],
		);
		const riverBoca = snap.fixtures.find((f) => f.externalId === "pmg-1");
		const espnRiverBoca = espn.find((f) => f.externalId === "401841658");
		expect(riverBoca?.kickoffUtc).toBe(espnRiverBoca?.kickoffUtc);
		const zero = snap.fixtures.find((f) => f.externalId === "pmg-2");
		const espnZero = espn.find((f) => f.homeScore === 0 && f.awayScore === 0);
		expect(zero?.kickoffUtc).toBe(espnZero?.kickoffUtc);
	});

	it("normaliza la muestra sintetica: 0-0, programado, playoff y zona", async () => {
		const snap = await promiedosAdapter.fetchSnapshot(
			makeCtx(loadFixture("promiedos-sample.synthetic.json")),
		);
		expect(snap.fixtures).toHaveLength(3);
		const zero = snap.fixtures.find((f) => f.externalId === "pmg-2");
		expect(zero).toMatchObject({
			homeScore: 0,
			awayScore: 0,
			status: "finished",
			round: 1,
			phaseHint: "clausura",
		});
		const sched = snap.fixtures.find((f) => f.externalId === "pmg-3");
		expect(sched).toMatchObject({
			status: "scheduled",
			homeScore: null,
			awayScore: null,
			phaseHint: "clausura-playoffs",
			round: 2,
		});
		expect(snap.standings[0]).toMatchObject({
			group: "A",
			points: 33,
			played: 16,
			goalsFor: 19,
			goalsAgainst: 7,
		});
		expect(snap.warnings.join("\n")).toContain("_nota");
	});

	it("sin torneo en el payload usa el torneo del contexto; sin ninguno, deja phaseHint null con warning", async () => {
		const payload = loadFixture<{ league: { name: string } }>(
			"promiedos-sample.synthetic.json",
		);
		payload.league.name = "Liga Profesional";
		const withCtx = await promiedosAdapter.fetchSnapshot(
			makeCtx(payload, { tournament: "apertura" }),
		);
		expect(withCtx.fixtures[0].phaseHint).toBe("apertura");
		const without = await promiedosAdapter.fetchSnapshot(makeCtx(payload));
		expect(without.fixtures[0].phaseHint).toBeNull();
		expect(without.warnings.join("\n")).toContain("torneo");
	});
});
