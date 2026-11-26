import { describe, expect, it } from "vitest";
import {
	leagueChampion,
	marginOverSecond,
	type ZonePhaseProgress,
	zonePhasesComplete,
} from "@/lib/analytics/champion";
import type { StandingRow } from "@/lib/data/types";

function row(
	slug: string,
	position: number,
	over: Partial<StandingRow> = {},
): StandingRow {
	return {
		position,
		team: { id: slug, name: slug, slug, shortCode: null },
		points: 60 - position,
		played: 32,
		won: 0,
		drawn: 0,
		lost: 0,
		goalsFor: 0,
		goalsAgainst: 0,
		goalDifference: 0,
		group: null,
		form: [],
		tieUnresolved: false,
		...over,
	};
}

const done: ZonePhaseProgress[] = [
	{ slug: "apertura", total: 240, finished: 240 },
	{ slug: "clausura", total: 240, finished: 240 },
];

describe("zonePhasesComplete", () => {
	it("ambas fases con todos los partidos finished: completas", () => {
		expect(zonePhasesComplete(done)).toBe(true);
	});
	it("falta un partido en Clausura: incompletas", () => {
		expect(
			zonePhasesComplete([
				done[0],
				{ slug: "clausura", total: 240, finished: 239 },
			]),
		).toBe(false);
	});
	it("una sola fase cargada (la otra sin partidos): incompletas", () => {
		expect(zonePhasesComplete([done[0]])).toBe(false);
		expect(zonePhasesComplete([])).toBe(false);
	});
	it("una fase con 0 partidos no cuenta como terminada", () => {
		expect(
			zonePhasesComplete([
				done[0],
				{ slug: "clausura", total: 0, finished: 0 },
			]),
		).toBe(false);
	});
});

describe("leagueChampion", () => {
	const annual = [row("boca-juniors", 1), row("rosario-central", 2)];

	it("fases completas y primero solo en la cima: campeon", () => {
		expect(leagueChampion(done, annual)?.slug).toBe("boca-juniors");
	});
	it("Clausura sin terminar: no hay campeon aunque haya lider", () => {
		const open = [done[0], { slug: "clausura", total: 240, finished: 200 }];
		expect(leagueChampion(open, annual)).toBeNull();
	});
	it("empate sin resolver en la cima (tie_unresolved): no hay campeon", () => {
		const tied = [
			row("boca-juniors", 1, { tieUnresolved: true }),
			row("rosario-central", 1, { tieUnresolved: true }),
		];
		expect(leagueChampion(done, tied)).toBeNull();
	});
	it("dos filas en la posicion 1 aunque la bandera falte: no hay campeon", () => {
		expect(
			leagueChampion(done, [row("a", 1), row("b", 1), row("c", 3)]),
		).toBeNull();
	});
	it("el primero marcado tie_unresolved: no hay campeon", () => {
		expect(
			leagueChampion(done, [row("a", 1, { tieUnresolved: true }), row("b", 2)]),
		).toBeNull();
	});
	it("un empate mas abajo no afecta al campeon", () => {
		const t = [
			row("a", 1),
			row("b", 2, { tieUnresolved: true }),
			row("c", 2, { tieUnresolved: true }),
		];
		expect(leagueChampion(done, t)?.slug).toBe("a");
	});
	it("sin tabla anual: no hay campeon", () => {
		expect(leagueChampion(done, [])).toBeNull();
	});
});

describe("marginOverSecond", () => {
	const at = (slug: string, points: number, position = 1) =>
		row(slug, position, { points });
	it("diferencia con el segundo y su equipo", () => {
		const m = marginOverSecond(
			[at("a", 63), at("b", 62, 2), at("c", 60, 3)],
			"a",
		);
		expect(m?.diff).toBe(1);
		expect(m?.rival.slug).toBe("b");
	});
	it("no depende del orden de las filas", () => {
		const m = marginOverSecond(
			[at("c", 60, 3), at("b", 58, 2), at("a", 63)],
			"a",
		);
		expect(m?.diff).toBe(3);
		expect(m?.rival.slug).toBe("c");
	});
	it("empate en el segundo puesto: el primero de la lista", () => {
		const m = marginOverSecond(
			[at("a", 70), at("b", 65, 2), at("c", 65, 2)],
			"a",
		);
		expect(m?.rival.slug).toBe("b");
		expect(m?.diff).toBe(5);
	});
	it("sin el equipo en la tabla o sin rivales: null", () => {
		expect(marginOverSecond([at("a", 10)], "x")).toBeNull();
		expect(marginOverSecond([at("a", 10)], "a")).toBeNull();
		expect(marginOverSecond([], "a")).toBeNull();
	});
});
