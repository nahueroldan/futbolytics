import { describe, expect, it } from "vitest";
import {
	COMPETITIONS,
	type Competition,
	DEFAULT_COMPETITION_KEY,
} from "@/lib/competitions";
import {
	competitionLabel,
	groupByCompetition,
} from "@/lib/ui/competition-groups";

const LPF = COMPETITIONS[0];
const COPA: Competition = {
	...LPF,
	slug: "copa",
	scope: "sa",
	leagueSlug: "copa",
	name: { es: "Copa", en: "Cup" },
};
const catalog = [LPF, COPA];
const m = (id: string, competitionKey?: string) => ({ id, competitionKey });

describe("groupByCompetition", () => {
	it("con una sola competencia devuelve un grupo con todo en orden", () => {
		const g = groupByCompetition(
			[m("1", DEFAULT_COMPETITION_KEY), m("2", DEFAULT_COMPETITION_KEY)],
			catalog,
		);
		expect(g).toHaveLength(1);
		expect(g[0].competition).toBe(LPF);
		expect(g[0].items.map((i) => i.id)).toEqual(["1", "2"]);
	});

	it("ordena los grupos por catalogo y conserva el orden interno", () => {
		const g = groupByCompetition(
			[m("1", "sa/copa"), m("2", DEFAULT_COMPETITION_KEY), m("3", "sa/copa")],
			catalog,
		);
		expect(g.map((x) => x.key)).toEqual([DEFAULT_COMPETITION_KEY, "sa/copa"]);
		expect(g[1].items.map((i) => i.id)).toEqual(["1", "3"]);
	});

	it("sin competitionKey asume la competencia por defecto", () => {
		const g = groupByCompetition([m("1")], catalog);
		expect(g[0].key).toBe(DEFAULT_COMPETITION_KEY);
	});

	it("claves fuera del catalogo van al final con competition null", () => {
		const g = groupByCompetition(
			[m("1", "zz/rara"), m("2", "sa/copa")],
			catalog,
		);
		expect(g.map((x) => x.key)).toEqual(["sa/copa", "zz/rara"]);
		expect(g[1].competition).toBeNull();
	});

	it("no genera grupos vacios", () => {
		expect(groupByCompetition([], catalog)).toEqual([]);
	});
});

describe("competitionLabel", () => {
	it("usa el nombre del catalogo en el idioma pedido", () => {
		expect(competitionLabel("sa/copa", "en", catalog)).toBe("Cup");
		expect(competitionLabel("sa/copa", "es", catalog)).toBe("Copa");
	});

	it("sin clave usa la competencia por defecto", () => {
		expect(competitionLabel(undefined, "es", catalog)).toBe(LPF.name.es);
	});

	it("una clave desconocida devuelve la clave", () => {
		expect(competitionLabel("zz/rara", "es", catalog)).toBe("zz/rara");
	});
});
