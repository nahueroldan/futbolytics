import { describe, expect, it } from "vitest";
import { COMPETITIONS, getCompetitions } from "@/lib/competitions";
import {
	groupCompetitions,
	hasMoreSoon,
	nextFabVisible,
	nextFocusIndex,
	nextRadioIndex,
	SECTION_ORDER,
	visibleSections,
	visualOrder,
} from "@/lib/ui/settings-menu";

describe("secciones del menu", () => {
	it("orden: Pais y competencia, Inicio, Idioma, Tema, Mi equipo", () => {
		expect(SECTION_ORDER).toEqual([
			"place",
			"home",
			"language",
			"theme",
			"team",
		]);
		expect(visibleSections({ home: true, team: true })).toEqual([
			...SECTION_ORDER,
		]);
	});
	it("Mi equipo (colores) solo aparece con un favorito", () => {
		expect(visibleSections({ team: true })).toEqual([
			"place",
			"language",
			"theme",
			"team",
		]);
		expect(visibleSections({ home: true })).not.toContain("team");
	});
	it("Inicio solo aparece en el inicio", () => {
		expect(visibleSections({})).toEqual(["place", "language", "theme"]);
		expect(visibleSections()).toEqual(["place", "language", "theme"]);
	});
	it("Pais y competencia siempre es lo primero", () => {
		expect(visibleSections({ home: false })[0]).toBe("place");
		expect(visibleSections({ home: true })[0]).toBe("place");
	});
});

describe("hasMoreSoon", () => {
	it("solo con un pais y una competencia", () => {
		expect(hasMoreSoon(1, 1)).toBe(true);
		expect(hasMoreSoon(1, 3)).toBe(false);
		expect(hasMoreSoon(2, 1)).toBe(false);
	});
});

describe("nextFabVisible", () => {
	const base = { prevY: 500, y: 500, visible: true, pinned: false };
	it("se oculta al bajar y reaparece al subir", () => {
		expect(nextFabVisible({ ...base, y: 560 })).toBe(false);
		expect(nextFabVisible({ ...base, visible: false, y: 440 })).toBe(true);
	});
	it("ignora movimientos chicos", () => {
		expect(nextFabVisible({ ...base, y: 504 })).toBe(true);
		expect(nextFabVisible({ ...base, visible: false, y: 496 })).toBe(false);
	});
	it("siempre visible arriba de todo o con el menu abierto", () => {
		expect(nextFabVisible({ ...base, prevY: 10, y: 60, visible: false })).toBe(
			true,
		);
		expect(nextFabVisible({ ...base, y: 900, pinned: true })).toBe(true);
	});
});

describe("nextFocusIndex (trampa de foco)", () => {
	it("da la vuelta en ambos sentidos", () => {
		expect(nextFocusIndex(4, 3, false)).toBe(0);
		expect(nextFocusIndex(4, 0, true)).toBe(3);
		expect(nextFocusIndex(4, 1, false)).toBe(2);
	});
	it("sin foco dentro entra por el primero o el ultimo", () => {
		expect(nextFocusIndex(4, -1, false)).toBe(0);
		expect(nextFocusIndex(4, -1, true)).toBe(3);
		expect(nextFocusIndex(0, -1, false)).toBe(-1);
	});
});

describe("nextRadioIndex", () => {
	it("flechas con vuelta, Home y End", () => {
		expect(nextRadioIndex(3, 0, "ArrowRight")).toBe(1);
		expect(nextRadioIndex(3, 2, "ArrowDown")).toBe(0);
		expect(nextRadioIndex(3, 0, "ArrowLeft")).toBe(2);
		expect(nextRadioIndex(3, 1, "ArrowUp")).toBe(0);
		expect(nextRadioIndex(3, 1, "Home")).toBe(0);
		expect(nextRadioIndex(4, 1, "End")).toBe(3);
	});
	it("otras teclas o sin opciones: -1", () => {
		expect(nextRadioIndex(3, 0, "a")).toBe(-1);
		expect(nextRadioIndex(0, 0, "ArrowRight")).toBe(-1);
	});
});

describe("agrupar competencias", () => {
	const c = (slug: string, group?: "leagues" | "cups") => ({ slug, group });
	it("Ligas primero, Copas despues, conservando el orden del catalogo", () => {
		const out = groupCompetitions([
			c("copa", "cups"),
			c("liga-a", "leagues"),
			c("super", "cups"),
			c("liga-b", "leagues"),
		]);
		expect(out.map((g) => g.group)).toEqual(["leagues", "cups"]);
		expect(out[0].items.map((i) => i.slug)).toEqual(["liga-a", "liga-b"]);
		expect(out[1].items.map((i) => i.slug)).toEqual(["copa", "super"]);
		expect(out.every((g) => g.heading)).toBe(true);
	});
	it("con un solo grupo no hay encabezado", () => {
		const out = groupCompetitions([c("a", "cups"), c("b", "cups")]);
		expect(out).toHaveLength(1);
		expect(out[0].heading).toBe(false);
	});
	it("sin grupo va al final y sin encabezado; un pais vacio da []", () => {
		const out = groupCompetitions([c("x"), c("liga", "leagues")]);
		expect(out.map((g) => [g.group, g.heading])).toEqual([
			["leagues", true],
			[null, false],
		]);
		expect(groupCompetitions([])).toEqual([]);
	});
	it("visualOrder es el orden de las flechas (grupo por grupo)", () => {
		expect(
			visualOrder([c("copa", "cups"), c("liga", "leagues"), c("s", "cups")]),
		).toEqual(["liga", "copa", "s"]);
	});
	it("el catalogo declara el grupo de cada competencia publica", () => {
		for (const comp of COMPETITIONS) expect(comp.group).toBeDefined();
		expect(visualOrder(getCompetitions("AR"))[0]).toBe("liga-profesional");
	});
});
