import { describe, expect, it } from "vitest";
import type { ZonePhaseProgress } from "@/lib/analytics/champion";
import type { StandingRow, TeamRef } from "@/lib/data/types";
import {
	bannerNameSize,
	bannerNameSizeMobile,
	favoriteStats,
	heroBanner,
	zoneLeaders,
} from "@/lib/ui/home-banners";

const team = (slug: string): TeamRef => ({ slug, name: slug }) as TeamRef;

const row = (
	slug: string,
	position: number,
	points: number,
	group: string | null = null,
	extra: Partial<StandingRow> = {},
): StandingRow => ({
	position,
	team: team(slug),
	points,
	played: 30,
	won: 0,
	drawn: 0,
	lost: 0,
	goalsFor: 0,
	goalsAgainst: 0,
	goalDifference: 0,
	group,
	form: [],
	tieUnresolved: false,
	...extra,
});

const done: ZonePhaseProgress[] = [
	{ slug: "apertura", total: 10, finished: 10 },
	{ slug: "clausura", total: 10, finished: 10 },
];
const open: ZonePhaseProgress[] = [
	{ slug: "apertura", total: 10, finished: 10 },
	{ slug: "clausura", total: 10, finished: 4 },
];

const annual = [row("a", 1, 60), row("b", 2, 55), row("c", 3, 50)];

describe("heroBanner", () => {
	it("con ambas fases terminadas y un unico primero: campeon con su ventaja", () => {
		const h = heroBanner(done, annual);
		expect(h?.kind).toBe("champion");
		expect(h?.team.slug).toBe("a");
		expect(h?.points).toBe(60);
		expect(h?.margin?.diff).toBe(5);
		expect(h?.margin?.rival.slug).toBe("b");
	});

	it("con la fase en curso: lider anual, sin campeon", () => {
		const h = heroBanner(open, annual);
		expect(h?.kind).toBe("annual");
		expect(h?.team.slug).toBe("a");
	});

	it("empate sin resolver en la cima: no se corona, queda el lider anual", () => {
		const tied = [
			row("a", 1, 60, null, { tieUnresolved: true }),
			row("b", 1, 60, null, { tieUnresolved: true }),
		];
		expect(heroBanner(done, tied)?.kind).toBe("annual");
	});

	it("sin tabla anual: null", () => {
		expect(heroBanner(done, [])).toBeNull();
	});

	it("un solo equipo: sin margen", () => {
		expect(heroBanner(open, [row("a", 1, 10)])?.margin).toBeNull();
	});
});

describe("zoneLeaders", () => {
	const zones = [
		row("x", 1, 20, "A"),
		row("y", 2, 18, "A"),
		row("z", 1, 22, "B"),
	];

	it("el primero de cada zona, en el orden pedido", () => {
		expect(zoneLeaders(zones, ["A", "B"]).map((l) => l.team.slug)).toEqual([
			"x",
			"z",
		]);
	});

	it("omite una zona sin primero", () => {
		expect(zoneLeaders(zones, ["A", "C"]).map((l) => l.zone)).toEqual(["A"]);
	});

	it("sin zonas: vacio", () => {
		expect(zoneLeaders([], [])).toEqual([]);
	});
});

describe("bannerNameSize", () => {
	it("un nombre corto llega al maximo", () => {
		expect(bannerNameSize("Boca", 11)).toBe(11);
	});
	it("un nombre largo achica, pero se parte en dos renglones", () => {
		const largo = bannerNameSize("Central Córdoba (SdE)", 11);
		expect(largo).toBeLessThan(11);
		expect(largo).toBeGreaterThan(5);
	});
	it("nunca supera el maximo y es positivo", () => {
		for (const n of ["Ríver", "Estudiantes de La Plata", "", "X"]) {
			const s = bannerNameSize(n, 9);
			expect(s).toBeGreaterThan(0);
			expect(s).toBeLessThanOrEqual(9);
		}
	});
});

describe("bannerNameSizeMobile", () => {
	it("el principal usa un tope menor que el de zona (es mucho mas ancho)", () => {
		expect(bannerNameSizeMobile("Boca", true)).toBe(6.2);
		expect(bannerNameSizeMobile("Boca", false)).toBe(9);
	});

	it("achica los nombres largos para que entren en dos lineas", () => {
		const largo = bannerNameSizeMobile("Independiente Rivadavia", false);
		expect(largo).toBeLessThan(9);
		expect(largo).toBeGreaterThan(0);
	});
});

describe("favoriteStats", () => {
	const zones = [
		row("boca", 2, 20, "A", {
			played: 10,
			won: 6,
			drawn: 2,
			lost: 2,
			goalsFor: 15,
			goalsAgainst: 9,
		}),
		row("river", 1, 22, "B", { played: 10 }),
	];
	const annual = [
		row("river", 1, 50, null, { played: 25 }),
		row("boca", 3, 44, null, { played: 25 }),
		row("lanus", 9, 30, null, {
			played: 25,
			won: 8,
			drawn: 6,
			lost: 11,
			goalsFor: 20,
			goalsAgainst: 25,
		}),
	];
	const stats = favoriteStats(zones, annual);

	it("un mapa con todos los equipos con fila (zona o anual)", () => {
		expect(Object.keys(stats).sort()).toEqual(["boca", "lanus", "river"]);
	});
	it("usa la fila de zona (torneo en curso) y suma la posicion anual", () => {
		expect(stats.boca).toMatchObject({
			zone: { name: "A", position: 2 },
			annualPosition: 3,
			points: 20,
			played: 10,
			won: 6,
			drawn: 2,
			lost: 2,
			goalsFor: 15,
			goalsAgainst: 9,
		});
	});
	it("sin zona cae a la fila anual", () => {
		expect(stats.lanus).toMatchObject({
			zone: null,
			annualPosition: 9,
			points: 30,
			played: 25,
			goalsAgainst: 25,
		});
	});
	it("sin filas: mapa vacio", () => {
		expect(favoriteStats([], [])).toEqual({});
	});
});
