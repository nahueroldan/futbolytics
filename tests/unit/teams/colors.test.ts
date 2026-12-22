import { describe, expect, it } from "vitest";
import { getTeamColors, KIT_PATTERNS, teamColorSlugs } from "@/lib/teams";
import colors from "@/lib/teams/colors.json";

const HEX = /^#[0-9a-f]{6}$/;
const entries = Object.entries(colors) as [
	string,
	{ colors: string[]; primary: string; secondary: string; pattern: string },
][];

describe("lib/teams/colors.json", () => {
	it("tiene los 30 equipos de la LPF , los 40 clubes no argentinos de la Libertadores y los 60 de las competencias argentinas", () => {
		expect(entries).toHaveLength(130);
		expect(teamColorSlugs()).toHaveLength(130);
	});

	it("cada equipo tiene primario no vacio, secundario y un patron valido", () => {
		for (const [slug, c] of entries) {
			expect(c.primary, slug).toMatch(HEX);
			expect(c.secondary, slug).toMatch(HEX);
			expect(c.colors[0], slug).toBe(c.primary);
			expect(c.colors[1], slug).toBe(c.secondary);
			expect(KIT_PATTERNS as readonly string[], slug).toContain(c.pattern);
		}
	});

	it("River Plate: primario blanco, secundario rojo y banda diagonal (sash)", () => {
		const river = getTeamColors("river-plate");
		expect(river.colors[0]).toBe("#ffffff");
		expect(river.colors[1]).toMatch(HEX);
		const [r, g, b] = [1, 3, 5].map((i) =>
			Number.parseInt(river.colors[1].slice(i, i + 2), 16),
		);
		// Rojo: el canal rojo domina claramente a los otros dos.
		expect(r).toBeGreaterThan(200);
		expect(g).toBeLessThan(60);
		expect(b).toBeLessThan(60);
		expect(river.pattern).toBe("sash");
	});

	it("el blanco es primario solo si la camiseta titular es predominantemente blanca", () => {
		for (const slug of [
			"river-plate",
			"velez-sarsfield",
			"huracan",
			"platense",
			"gimnasia-la-plata",
		])
			expect(getTeamColors(slug).colors[0], slug).toBe("#ffffff");
	});

	it("Belgrano: primario celeste (el blanco del escudo es secundario)", () => {
		const belgrano = getTeamColors("belgrano");
		expect(belgrano.colors).toEqual(["#16c2f2", "#ffffff"]);
		expect(belgrano.pattern).toBe("solid");
	});

	it("los clubes de camiseta de color no tienen blanco de primario (identidad, no area del escudo)", () => {
		const expected: Record<string, string> = {
			"atletico-tucuman": "#61bbf0",
			instituto: "#e42233",
			"argentinos-juniors": "#eb2d32",
			"defensa-y-justicia": "#fadc02",
			"central-cordoba-sde": "#000000",
			"deportivo-riestra": "#000000",
			"gimnasia-mendoza": "#000000",
		};
		for (const [slug, primary] of Object.entries(expected)) {
			const c = getTeamColors(slug);
			expect(c.colors[0], slug).toBe(primary);
			expect(c.colors[0], slug).not.toBe("#ffffff");
		}
	});

	it("los de rayas de dos colores no cambian de primario", () => {
		expect(getTeamColors("boca-juniors").colors).toEqual([
			"#07458c",
			"#f9b919",
		]);
		expect(getTeamColors("racing-club").colors[0]).toBe("#0ca5e2");
		expect(getTeamColors("estudiantes-de-la-plata").colors[0]).toBe("#ed1e27");
	});
});
