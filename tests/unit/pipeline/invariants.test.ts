import { describe, expect, it } from "vitest";
import {
	checkSnapshotInvariants,
	mappableRatio,
} from "../../../scripts/pipeline/invariants";
import { AR_LIGA_PROFESIONAL } from "../../../scripts/pipeline/profiles";
import type { CompetitionProfile } from "../../../scripts/pipeline/profiles/types";
import {
	isPromiedosDisabled,
	MIN_MAPPABLE_RATIO,
} from "../../../scripts/pipeline/run";
import type {
	NormalizedFixture,
	SourceSnapshot,
} from "../../../scripts/pipeline/sources/types";
import { fullSnapshot } from "../../helpers/snapshot";

const clone = (s: SourceSnapshot): SourceSnapshot => structuredClone(s);

describe("invariantes", () => {
	it("un snapshot completo y consistente no tiene errores", () => {
		expect(checkSnapshotInvariants(fullSnapshot()).errors).toEqual([]);
	});

	it("falta un equipo: error de cantidad", () => {
		const s = clone(fullSnapshot());
		s.fixtures.pop();
		expect(checkSnapshotInvariants(s).errors.join()).toContain(
			"equipos distintos",
		);
	});

	it("equipo repetido en la misma fecha", () => {
		const s = clone(fullSnapshot());
		const dup: NormalizedFixture = {
			...s.fixtures[0],
			externalId: "dup",
			homeTeamExtId: s.fixtures[0].homeTeamExtId,
			awayTeamExtId: s.fixtures[1].awayTeamExtId,
		};
		s.fixtures.push(dup);
		expect(checkSnapshotInvariants(s).errors.join()).toContain("repetido");
	});

	it("standings con zonas mal repartidas", () => {
		const s = clone(fullSnapshot());
		s.standings[0].group = "B";
		expect(checkSnapshotInvariants(s).errors.join()).toContain("2 zonas de 15");
	});

	it("finished sin score", () => {
		const s = clone(fullSnapshot());
		s.fixtures[0].homeScore = null;
		expect(checkSnapshotInvariants(s).errors.join()).toContain("sin score");
	});
});

describe("cobertura de mappings", () => {
	const ids = (n: number) =>
		new Set(Array.from({ length: n }, (_, i) => `t${i}`));
	const snap = (pairs: Array<[string, string]>) => ({
		fixtures: pairs.map(([h, a], i) => ({
			...fullSnapshot().fixtures[0],
			externalId: `f${i}`,
			homeTeamExtId: h,
			awayTeamExtId: a,
		})),
	});

	it("sin ningun mapping el ratio es 0 (snapshot de Promiedos con promiedosId null)", () => {
		const r = mappableRatio(
			snap([
				["a", "b"],
				["c", "d"],
			]),
			new Set(),
		);
		expect(r).toEqual({ mappable: 0, total: 2, ratio: 0 });
		expect(r.ratio).toBeLessThan(MIN_MAPPABLE_RATIO);
	});

	it("cuenta solo partidos con AMBOS equipos mapeados", () => {
		const r = mappableRatio(
			snap([
				["t0", "t1"],
				["t0", "zz"],
				["t2", "t3"],
				["t4", "t5"],
			]),
			ids(4),
		);
		expect(r).toMatchObject({ mappable: 2, total: 4, ratio: 0.5 });
	});

	it("snapshot vacio no se considera sin cobertura", () => {
		expect(mappableRatio({ fixtures: [] }, new Set()).ratio).toBe(1);
	});
});

describe("kill switch de Promiedos", () => {
	it("solo 'false' o '0' lo desactivan", () => {
		expect(isPromiedosDisabled({ SOURCE_PROMIEDOS_ENABLED: "false" })).toBe(
			true,
		);
		expect(isPromiedosDisabled({ SOURCE_PROMIEDOS_ENABLED: " FALSE " })).toBe(
			true,
		);
		expect(isPromiedosDisabled({ SOURCE_PROMIEDOS_ENABLED: "0" })).toBe(true);
		expect(isPromiedosDisabled({ SOURCE_PROMIEDOS_ENABLED: "true" })).toBe(
			false,
		);
		expect(isPromiedosDisabled({})).toBe(false);
	});
});

describe.each([
	AR_LIGA_PROFESIONAL,
	// Perfil sintetico distinto: 4 equipos, 2 zonas de 2, fase "liga" de 3 fechas.
	{
		...AR_LIGA_PROFESIONAL,
		key: "zz/mini",
		invariants: { teams: 4, zoneRounds: 3, zones: 2, regularPhases: ["liga"] },
	} satisfies CompetitionProfile,
])("invariantes parametrizados por perfil ($key)", (profile) => {
	const { teams, zoneRounds, zones, regularPhases } = profile.invariants;
	const phase = regularPhases[0];
	/** Una fecha completa: teams/2 partidos y zonas parejas. */
	const build = (): SourceSnapshot => {
		const ids = Array.from({ length: teams }, (_, i) => `t${i}`);
		return {
			source: "espn",
			fetchedAt: "2026-11-25T12:00:00.000Z",
			fixtures: Array.from({ length: teams / 2 }, (_, i) => ({
				externalId: `f${i}`,
				homeTeamExtId: ids[i * 2],
				awayTeamExtId: ids[i * 2 + 1],
				kickoffUtc: "2026-01-20T18:00:00.000Z",
				round: 1,
				phaseHint: phase,
				status: "scheduled" as const,
				homeScore: null,
				awayScore: null,
			})),
			standings: ids.map((t, i) => ({
				phaseHint: phase,
				group: `Z${Math.floor(i / (teams / zones))}`,
				teamExtId: t,
				position: null,
				played: 0,
				points: 0,
				won: null,
				drawn: null,
				lost: null,
				goalsFor: null,
				goalsAgainst: null,
			})),
			relegation: [],
			warnings: [],
			raw: [],
		};
	};

	it("un snapshot que cumple el perfil no tiene errores", () => {
		expect(checkSnapshotInvariants(build(), profile).errors).toEqual([]);
	});

	it("falta un equipo: exige la cantidad del perfil", () => {
		const s = build();
		s.fixtures.pop();
		expect(checkSnapshotInvariants(s, profile).errors.join()).toContain(
			`se esperaban ${teams}`,
		);
	});

	it("zonas mal repartidas: exige las zonas del perfil", () => {
		const s = build();
		s.standings[0].group = "OTRA";
		expect(checkSnapshotInvariants(s, profile).errors.join()).toContain(
			`se esperaban ${zones} zonas de ${teams / zones}`,
		);
	});

	it("mas fechas que las del perfil es error", () => {
		const s = build();
		for (let r = 2; r <= zoneRounds + 1; r++)
			s.fixtures.push({ ...s.fixtures[0], externalId: `x${r}`, round: r });
		expect(checkSnapshotInvariants(s, profile).errors.join()).toContain(
			`maximo ${zoneRounds}`,
		);
	});
});
