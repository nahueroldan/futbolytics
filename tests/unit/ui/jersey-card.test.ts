import { describe, expect, it } from "vitest";
import { contrastRatio, parseHex } from "@/lib/contrast";
import { getTeamColors, type KitPattern, teamColorSlugs } from "@/lib/teams";
import {
	CARD_MIN_CONTRAST,
	edgeColor,
	INK_DARK,
	INK_LIGHT,
	inkOn,
	jerseyCard,
} from "@/lib/ui/jersey-card";

const PATTERNS: KitPattern[] = [
	"solid",
	"vertical",
	"horizontal",
	"sash",
	"halves",
];

const aa = (c: ReturnType<typeof jerseyCard>) =>
	contrastRatio(parseHex(c.ink), parseHex(c.body));

describe("jerseyCard", () => {
	it("hay 130 equipos con colores (30 LPF + 40 Libertadores + 60 argentinos)", () => {
		expect(teamColorSlugs()).toHaveLength(130);
	});

	it("los 130 equipos llegan a AA (4.5:1) con su camiseta real", () => {
		for (const slug of teamColorSlugs()) {
			const { colors, pattern } = getTeamColors(slug);
			expect(
				aa(jerseyCard(colors, pattern)),
				`${slug} (${pattern})`,
			).toBeGreaterThanOrEqual(CARD_MIN_CONTRAST);
		}
	});

	it("los 130 equipos llegan a AA con cualquier diseno de camiseta", () => {
		for (const slug of teamColorSlugs()) {
			const { colors } = getTeamColors(slug);
			for (const pattern of PATTERNS) {
				expect(
					aa(jerseyCard(colors, pattern)),
					`${slug} (${pattern})`,
				).toBeGreaterThanOrEqual(CARD_MIN_CONTRAST);
			}
		}
	});

	const EXTREMES: [string, string[]][] = [
		["blanco y negro", ["#ffffff", "#000000"]],
		["negro y blanco", ["#000000", "#ffffff"]],
		["amarillo y azul marino", ["#ffe600", "#001a57"]],
		["gris de cruce #777777", ["#777777", "#777777"]],
		["gris #767676 y blanco", ["#767676", "#ffffff"]],
		["gris #747474", ["#747474"]],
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
					aa(jerseyCard(colors, pattern)),
					`${nombre} (${pattern})`,
				).toBeGreaterThanOrEqual(CARD_MIN_CONTRAST);
			}
		});
	}

	it("el cuerpo es el color principal y la tinta, blanco o negro", () => {
		expect(jerseyCard(["#ffffff", "#000000"], "vertical")).toMatchObject({
			body: "#ffffff",
			ink: INK_DARK,
		});
		expect(jerseyCard(["#07458c", "#f9b919"], "horizontal")).toMatchObject({
			body: "#07458c",
			ink: INK_LIGHT,
		});
	});

	it("el marco usa el diseno de la camiseta, o el secundario si es lisa", () => {
		const rayas = jerseyCard(["#eec709", "#048a40"], "vertical").trim;
		expect(rayas).toContain("#eec709");
		expect(rayas).toContain("#048a40");
		expect(rayas).toMatch(/\d+(\.\d+)?%/);
		expect(jerseyCard(["#bf0913", "#ffffff"], "solid").trim).toBe(
			"linear-gradient(#ffffff, #ffffff)",
		);
		expect(jerseyCard(["#bf0913"], "solid").trim).toBe(
			"linear-gradient(#bf0913, #bf0913)",
		);
	});

	it("inkOn elige el de mayor contraste", () => {
		expect(inkOn("#000000")).toBe(INK_LIGHT);
		expect(inkOn("#ffffff")).toBe(INK_DARK);
	});
});

describe("edgeColor", () => {
	it("oscurece el color principal", () => {
		expect(edgeColor(["#ffffff"])).toBe("#737373");
		expect(edgeColor(["#000000"])).toBe("#000000");
	});
});
