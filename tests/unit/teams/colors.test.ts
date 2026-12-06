import { describe, expect, it } from "vitest";
import { getTeamColors, KIT_PATTERNS, teamColorSlugs } from "@/lib/teams";
import colors from "@/lib/teams/colors.json";

const HEX = /^#[0-9a-f]{6}$/;
const entries = Object.entries(colors) as [
	string,
	{ colors: string[]; primary: string; secondary: string; pattern: string },
][];

describe("lib/teams/colors.json", () => {
	it("tiene los 30 equipos de la LPF y los 40 clubes no argentinos de la Libertadores", () => {
		expect(entries).toHaveLength(70);
		expect(teamColorSlugs()).toHaveLength(70);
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

	it("los escudos con el blanco como color de mayor area lo llevan de primario", () => {
		for (const slug of [
			"river-plate",
			"velez-sarsfield",
			"platense",
			"belgrano",
			"central-cordoba-sde",
			"deportivo-riestra",
			"gimnasia-mendoza",
		])
			expect(getTeamColors(slug).colors[0], slug).toBe("#ffffff");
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
