import { describe, expect, it } from "vitest";
import { COMPETITIONS } from "@/lib/competitions";
import {
	BAR_ITEMS,
	isActivePath,
	MORE_ITEMS,
	NAV_ITEMS,
	navHref,
	visibleNavItems,
} from "@/lib/ui/nav-items";

const LPF = COMPETITIONS[0];
const KEY = "ar/liga-profesional";

describe("destinos de la navegacion", () => {
	it("la barra movil lleva 5 fijos y Mas el resto, sin repetir", () => {
		expect(BAR_ITEMS.map((i) => i.key)).toEqual([
			"home",
			"tables",
			"fixture",
			"bracket",
			"teams",
		]);
		expect(MORE_ITEMS.map((i) => i.key)).toEqual(["averages"]);
		expect([...BAR_ITEMS, ...MORE_ITEMS]).toHaveLength(NAV_ITEMS.length);
	});
	it("solo el inicio es global; el resto cuelga de la competencia", () => {
		const scoped = Object.fromEntries(NAV_ITEMS.map((i) => [i.key, i.scoped]));
		expect(scoped).toEqual({
			home: false,
			tables: true,
			fixture: true,
			bracket: true,
			teams: true,
			averages: true,
		});
		for (const i of NAV_ITEMS.filter((x) => x.scoped)) {
			expect(i.section).toBe(i.href.slice(1));
		}
	});
});

describe("navHref", () => {
	it("los scoped usan la competencia; los globales no", () => {
		const byKey = Object.fromEntries(
			NAV_ITEMS.map((i) => [i.key, navHref(i, KEY)]),
		);
		expect(byKey).toEqual({
			home: "/",
			tables: "/ar/liga-profesional/tablas",
			fixture: "/ar/liga-profesional/fixture",
			bracket: "/ar/liga-profesional/llaves",
			teams: "/ar/liga-profesional/equipos",
			averages: "/ar/liga-profesional/promedios",
		});
	});
});

describe("navHref con la Libertadores", () => {
	it("Inicio y Equipos van a los de la competencia actual", () => {
		const byKey = Object.fromEntries(
			NAV_ITEMS.map((i) => [i.key, navHref(i, "conmebol/libertadores")]),
		);
		expect(byKey.home).toBe("/conmebol/libertadores");
		expect(byKey.tables).toBe("/conmebol/libertadores/tablas");
		expect(byKey.teams).toBe("/conmebol/libertadores/equipos");
	});
	it("el inicio de la copa esta activo en su raiz, no en sus secciones", () => {
		expect(isActivePath("/conmebol/libertadores", "/")).toBe(true);
		expect(isActivePath("/conmebol/libertadores/tablas", "/")).toBe(false);
	});
});

describe("visibleNavItems", () => {
	it("con la LPF se ven todos", () => {
		expect(visibleNavItems(NAV_ITEMS, LPF)).toHaveLength(NAV_ITEMS.length);
	});
	it("Promedios solo si la competencia lo habilita", () => {
		const sinPromedios = {
			sections: ["tablas", "fixture", "llaves", "equipos"] as const,
		};
		const keys = visibleNavItems(NAV_ITEMS, sinPromedios).map((i) => i.key);
		expect(keys).not.toContain("averages");
		expect(keys).toEqual(["home", "tables", "fixture", "bracket", "teams"]);
	});
	it("sin competencia quedan solo los globales", () => {
		expect(visibleNavItems(NAV_ITEMS, null).map((i) => i.key)).toEqual([
			"home",
		]);
	});
});

describe("isActivePath", () => {
	it("el inicio solo coincide exacto", () => {
		expect(isActivePath("/", "/")).toBe(true);
		expect(isActivePath("/tablas", "/")).toBe(false);
		expect(isActivePath("/ar/liga-profesional/tablas", "/")).toBe(false);
	});
	it("Equipos de una competencia y las fichas cuentan como Equipos", () => {
		expect(isActivePath("/ar/liga-profesional/equipos", "/equipos")).toBe(true);
		expect(isActivePath("/conmebol/libertadores/equipos", "/equipos")).toBe(
			true,
		);
	});
	it("las secciones coinciden por segmento", () => {
		expect(isActivePath("/equipos", "/equipos")).toBe(true);
		expect(isActivePath("/equipos/river", "/equipos")).toBe(true);
		expect(isActivePath("/equiposx", "/equipos")).toBe(false);
		expect(isActivePath("/fixture/dia/2026-01-20", "/fixture")).toBe(true);
	});
	it("ignora el prefijo /{scope}/{comp} de las rutas de competencia", () => {
		expect(isActivePath("/ar/liga-profesional/tablas", "/tablas")).toBe(true);
		expect(isActivePath("/ar/liga-profesional/tablas/anual", "/tablas")).toBe(
			true,
		);
		expect(
			isActivePath("/ar/liga-profesional/fixture/dia/2026-01-20", "/fixture"),
		).toBe(true);
		expect(isActivePath("/ar/liga-profesional/tablas", "/fixture")).toBe(false);
		expect(isActivePath("/ar/liga-profesional/promedios", "/promedios")).toBe(
			true,
		);
	});
	it("Equipos no se activa con una competencia llamada igual a un equipo", () => {
		expect(isActivePath("/equipos/ar-liga", "/tablas")).toBe(false);
	});
});
