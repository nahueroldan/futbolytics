import { describe, expect, it } from "vitest";
import {
	BAR_ITEMS,
	isActivePath,
	MORE_ITEMS,
	NAV_ITEMS,
} from "@/lib/ui/nav-items";

describe("destinos de la navegacion", () => {
	it("la barra movil lleva 5 fijos y Mas el resto, sin repetir", () => {
		expect(BAR_ITEMS.map((i) => i.key)).toEqual([
			"home",
			"tables",
			"fixture",
			"bracket",
			"teams",
		]);
		expect(MORE_ITEMS.map((i) => i.key)).toEqual(["stats", "averages"]);
		expect([...BAR_ITEMS, ...MORE_ITEMS]).toHaveLength(NAV_ITEMS.length);
	});
});

describe("isActivePath", () => {
	it("el inicio solo coincide exacto", () => {
		expect(isActivePath("/", "/")).toBe(true);
		expect(isActivePath("/tablas", "/")).toBe(false);
	});
	it("las secciones coinciden por segmento", () => {
		expect(isActivePath("/equipos", "/equipos")).toBe(true);
		expect(isActivePath("/equipos/river", "/equipos")).toBe(true);
		expect(isActivePath("/equiposx", "/equipos")).toBe(false);
		expect(isActivePath("/fixture/dia/2026-01-20", "/fixture")).toBe(true);
	});
});
