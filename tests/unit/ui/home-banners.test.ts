import { describe, expect, it } from "vitest";
import type { ZonePhaseProgress } from "@/lib/analytics/champion";
import type { StandingRow, TeamRef } from "@/lib/data/types";
import {
	bannerNameSize,
	bannerNameSizeMobile,
	bannerRefs,
	bannerScale,
	favoriteBannerCss,
	favoriteStats,
	heroBanner,
	visibleBanners,
	visibleLeaders,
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

describe("visibleLeaders", () => {
	const leaders = zoneLeaders(
		[row("a", 1, 30, "A"), row("c", 1, 28, "B")],
		["A", "B"],
	);

	it("con campeon de liga: solo el campeon, sin lideres de zona", () => {
		const hero = heroBanner(done, annual);
		expect(hero?.kind).toBe("champion");
		expect(visibleLeaders(hero, leaders)).toEqual([]);
	});

	it("sin campeon (fase en curso): se muestran todos los lideres", () => {
		const hero = heroBanner(open, annual);
		expect(visibleLeaders(hero, leaders)).toHaveLength(2);
	});

	it("empate sin resolver en la cima: no hay campeon, se muestran los lideres", () => {
		const tied = [
			row("a", 1, 60, null, { tieUnresolved: true }),
			row("b", 2, 55),
		];
		const hero = heroBanner(done, tied);
		expect(hero?.kind).toBe("annual");
		expect(visibleLeaders(hero, leaders)).toHaveLength(2);
	});

	it("sin banner principal: se muestran los lideres", () => {
		expect(visibleLeaders(null, leaders)).toHaveLength(2);
	});

	it("con el campeon, bannerRefs deja solo el principal (el CSS del favorito no cuenta lideres)", () => {
		const hero = heroBanner(done, annual);
		expect(
			bannerRefs(hero, visibleLeaders(hero, leaders)).map((r) => r.key),
		).toEqual(["hero"]);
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

describe("banners sin repetir al favorito", () => {
	const hero = {
		kind: "champion" as const,
		team: team("boca"),
		points: 40,
		played: 20,
		margin: null,
	};
	const leaders = [
		{ zone: "A", team: team("boca"), points: 30, played: 15 },
		{ zone: "B", team: team("river"), points: 28, played: 15 },
		{ zone: "C", team: team("lanus"), points: 27, played: 15 },
	];
	const refs = bannerRefs(hero, leaders);

	it("bannerRefs: el principal y los lideres, en orden, con clave y equipo", () => {
		expect(refs).toEqual([
			{ key: "hero", kind: "hero", slug: "boca" },
			{ key: "zone-A", kind: "leader", slug: "boca" },
			{ key: "zone-B", kind: "leader", slug: "river" },
			{ key: "zone-C", kind: "leader", slug: "lanus" },
		]);
		expect(bannerRefs(null, [])).toEqual([]);
	});

	it("visibleBanners: sin favorito (o uno que no figura) quedan todos", () => {
		expect(visibleBanners(refs, null)).toEqual(refs);
		expect(visibleBanners(refs, "otro")).toEqual(refs);
	});

	it("visibleBanners: favorito campeon y lider de zona: se sacan los dos banners", () => {
		expect(visibleBanners(refs, "boca").map((r) => r.key)).toEqual([
			"zone-B",
			"zone-C",
		]);
	});

	it("visibleBanners: favorito solo lider de zona: se saca solo ese", () => {
		expect(visibleBanners(refs, "river").map((r) => r.key)).toEqual([
			"hero",
			"zone-A",
			"zone-C",
		]);
	});

	it("favoriteBannerCss: una regla por equipo con banner; oculta y recuenta lo que queda", () => {
		const css = favoriteBannerCss(refs);
		expect(css).toContain(".bnr{--bnr-rest:4;--bnr-k:0.85;}");
		expect(css).toContain(
			'html[data-fav-team="boca"] .bnr>li[data-team="boca"]:not(.bnr-fav){display:none;}',
		);
		expect(css).toContain(
			'html[data-fav-team="boca"] .bnr{--bnr-rest:2;--bnr-k:1.45;}',
		);
		expect(css).toContain(
			'html[data-fav-team="river"] .bnr{--bnr-rest:3;--bnr-k:1;}',
		);
		// Un equipo que no esta en ningun banner no tiene regla (no se oculta nada).
		expect(css).not.toContain('data-fav-team="velez"');
	});

	it("favoriteBannerCss: en movil un lider suelto (cantidad impar) ocupa las dos columnas", () => {
		const par = favoriteBannerCss(refs);
		// Con tres lideres, sin el favorito siempre quedan dos (par): ninguna regla de ancho.
		expect(par).not.toContain("grid-column");
		const impar = favoriteBannerCss(
			bannerRefs(hero, [
				{ zone: "A", team: team("boca"), points: 30, played: 15 },
				{ zone: "B", team: team("river"), points: 28, played: 15 },
			]),
		);
		// Favorito boca (campeon y lider A): queda solo B, impar, y ocupa todo el ancho.
		expect(impar).toContain(
			'@media (max-width:639px){html[data-fav-team="boca"] .bnr>li[data-banner="zone-B"]{grid-column:1/-1;}}',
		);
	});

	it("bannerScale: con menos banners apilados cada uno crece", () => {
		expect(bannerScale(1)).toBeGreaterThan(bannerScale(2));
		expect(bannerScale(2)).toBeGreaterThan(bannerScale(3));
		expect(bannerScale(3)).toBe(1);
		expect(bannerScale(4)).toBeLessThan(1);
		expect(bannerScale(0)).toBe(bannerScale(1));
	});

	it("favoriteBannerCss: nunca deja --bnr-rest en 0 y descarta claves o slugs raros", () => {
		const solo = favoriteBannerCss(bannerRefs(hero, []));
		expect(solo).toContain(
			'html[data-fav-team="boca"] .bnr{--bnr-rest:1;--bnr-k:2.1;}',
		);
		const raro = favoriteBannerCss([
			{ key: "hero", kind: "hero", slug: 'x"]{}' },
			{ key: "zone-A", kind: "leader", slug: "boca" },
		]);
		expect(raro).not.toContain('x"');
		expect(raro).toContain('data-fav-team="boca"');
		expect(favoriteBannerCss([])).toBe(".bnr{--bnr-rest:1;--bnr-k:2.1;}");
	});
});
