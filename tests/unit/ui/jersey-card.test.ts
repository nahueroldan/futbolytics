import { describe, expect, it } from "vitest";
import { contrastRatio, parseHex } from "@/lib/contrast";
import { getTeamColors, type KitPattern, teamColorSlugs } from "@/lib/teams";
import {
	CARD_MIN_CONTRAST,
	edgeColor,
	INK_DARK,
	INK_LIGHT,
	jerseyInk,
	paintColors,
} from "@/lib/ui/jersey-card";

const PATTERNS: KitPattern[] = [
	"solid",
	"vertical",
	"horizontal",
	"sash",
	"halves",
];

/** Peor contraste de la tinta contra el fondo que realmente queda detras del texto. */
function worstRatio(colors: string[], pattern: KitPattern): number {
	const { ink, plate } = jerseyInk(colors, pattern);
	const behind = plate ? [plate] : paintColors(colors, pattern);
	return Math.min(
		...behind.map((bg) => contrastRatio(parseHex(ink), parseHex(bg))),
	);
}

describe("jerseyInk", () => {
	it("hay 30 equipos con colores", () => {
		expect(teamColorSlugs()).toHaveLength(30);
	});

	it("los 30 equipos llegan a AA (4.5:1) con su camiseta real", () => {
		for (const slug of teamColorSlugs()) {
			const { colors, pattern } = getTeamColors(slug);
			expect(
				worstRatio(colors, pattern),
				`${slug} (${pattern})`,
			).toBeGreaterThanOrEqual(CARD_MIN_CONTRAST);
		}
	});

	it("los 30 equipos llegan a AA con cualquier diseno de camiseta", () => {
		for (const slug of teamColorSlugs()) {
			const { colors } = getTeamColors(slug);
			for (const pattern of PATTERNS) {
				expect(
					worstRatio(colors, pattern),
					`${slug} (${pattern})`,
				).toBeGreaterThanOrEqual(CARD_MIN_CONTRAST);
			}
		}
	});

	const EXTREMES: [string, string[]][] = [
		["blanco y negro", ["#ffffff", "#000000"]],
		["negro y blanco", ["#000000", "#ffffff"]],
		["amarillo y azul marino", ["#ffe600", "#001a57"]],
		["gris de cruce (#777777)", ["#777777", "#777777"]],
		["gris de cruce y blanco", ["#767676", "#ffffff"]],
		["rojo puro y celeste", ["#ff0000", "#87ceeb"]],
		["verde neon y violeta oscuro", ["#39ff14", "#2a0845"]],
		["un solo color claro", ["#fafafa"]],
		["un solo color oscuro", ["#050505"]],
		["sin colores (neutro)", []],
	];
	for (const [nombre, colors] of EXTREMES) {
		it(`extremos: ${nombre} llega a AA en todos los disenos`, () => {
			for (const pattern of PATTERNS) {
				expect(
					worstRatio(colors, pattern),
					`${nombre} (${pattern})`,
				).toBeGreaterThanOrEqual(CARD_MIN_CONTRAST);
			}
		});
	}

	it("camiseta clara: tinta negra y sin placa", () => {
		expect(jerseyInk(["#ffffff"], "solid")).toEqual({
			ink: INK_DARK,
			plate: null,
		});
	});

	it("camiseta oscura: tinta blanca y sin placa", () => {
		expect(jerseyInk(["#0a1a3a", "#101010"], "vertical")).toEqual({
			ink: INK_LIGHT,
			plate: null,
		});
	});

	it("camiseta clara y oscura a la vez: el texto va sobre una placa plana del color principal", () => {
		const r = jerseyInk(["#ffe600", "#001a57"], "vertical");
		expect(r.plate).toBe("#ffe600");
		expect(r.ink).toBe(INK_DARK);
	});

	it("liso usa solo el color principal (el secundario no cuenta)", () => {
		expect(paintColors(["#ffffff", "#000000"], "solid")).toEqual(["#ffffff"]);
		expect(paintColors(["#ffffff", "#000000"], "vertical")).toEqual([
			"#ffffff",
			"#000000",
		]);
	});
});

describe("edgeColor", () => {
	it("oscurece el color principal", () => {
		expect(edgeColor(["#ffffff"])).toBe("#737373");
		expect(edgeColor(["#000000"])).toBe("#000000");
	});
});
