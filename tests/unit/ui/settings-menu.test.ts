import { describe, expect, it } from "vitest";
import {
	nextFabVisible,
	nextFocusIndex,
	SECTION_ORDER,
	visibleSections,
} from "@/lib/ui/settings-menu";

describe("secciones del menu", () => {
	it("orden: Tema, Idioma, Pais, Competencia", () => {
		expect(SECTION_ORDER).toEqual([
			"theme",
			"language",
			"country",
			"competition",
		]);
		expect(visibleSections({ countries: 1, competitions: 1 })).toEqual([
			...SECTION_ORDER,
		]);
	});
	it("oculta Pais y Competencia si no hay nada que mostrar", () => {
		expect(visibleSections({ countries: 0, competitions: 0 })).toEqual([
			"theme",
			"language",
		]);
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
