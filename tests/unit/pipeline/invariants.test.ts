import { describe, expect, it } from "vitest";
import { checkSnapshotInvariants } from "../../../scripts/pipeline/invariants";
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
