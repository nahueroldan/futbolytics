import { describe, expect, it } from "vitest";
import {
	checkSnapshotInvariants,
	mappableRatio,
} from "../../../scripts/pipeline/invariants";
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
