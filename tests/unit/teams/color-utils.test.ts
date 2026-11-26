import { describe, expect, it } from "vitest";
import { getCrestHdSrc, getCrestSrc, getTeamColors } from "@/lib/teams";
import {
	colorDistance,
	dominantColors,
	hexToRgb,
	lightness,
	pickColors,
	quantize,
	rgbToHex,
	rgbToHsl,
} from "@/lib/teams/color-utils";

type RGB = [number, number, number];

/** Imagen sintetica RGBA: lista de [color, cantidad de pixeles, alpha]. */
function image(parts: [RGB, number, number?][]): Uint8Array {
	const total = parts.reduce((n, [, c]) => n + c, 0);
	const buf = new Uint8Array(total * 4);
	let i = 0;
	for (const [[r, g, b], count, a = 255] of parts) {
		for (let k = 0; k < count; k++) {
			buf.set([r, g, b, a], i);
			i += 4;
		}
	}
	return buf;
}

const RED: RGB = [220, 30, 40];
const BLUE: RGB = [10, 70, 150];
const YELLOW: RGB = [250, 190, 20];
const WHITE: RGB = [255, 255, 255];
const BLACK: RGB = [0, 0, 0];

describe("conversion", () => {
	it("hex <-> rgb", () => {
		expect(rgbToHex([255, 0, 128])).toBe("#ff0080");
		expect(hexToRgb("#ff0080")).toEqual([255, 0, 128]);
		expect(hexToRgb(rgbToHex(BLUE))).toEqual(BLUE);
		expect(() => hexToRgb("rojo")).toThrow();
	});

	it("rgbToHsl en primarios y grises", () => {
		expect(rgbToHsl([255, 0, 0])).toEqual([0, 1, 0.5]);
		expect(rgbToHsl([0, 255, 0])[0]).toBe(120);
		expect(rgbToHsl([0, 0, 255])[0]).toBe(240);
		expect(rgbToHsl([128, 128, 128])[1]).toBe(0);
	});

	it("lightness distingue blanco, negro y medios", () => {
		expect(lightness(WHITE)).toBeCloseTo(1);
		expect(lightness(BLACK)).toBe(0);
		expect(lightness([128, 128, 128])).toBeCloseTo(0.5, 1);
	});
});

describe("colorDistance", () => {
	it("es 0 para colores iguales y simetrica", () => {
		expect(colorDistance(RED, RED)).toBe(0);
		expect(colorDistance(RED, BLUE)).toBeCloseTo(colorDistance(BLUE, RED));
	});

	it("blanco vs negro ~100 y rojo vs rojo parecido es chico", () => {
		expect(colorDistance(WHITE, BLACK)).toBeGreaterThan(95);
		expect(colorDistance(RED, [225, 35, 45])).toBeLessThan(8);
		expect(colorDistance(RED, BLUE)).toBeGreaterThan(50);
	});
});

describe("quantize", () => {
	it("ignora pixeles transparentes", () => {
		const bins = quantize(
			image([
				[RED, 50],
				[BLUE, 500, 0],
			]),
		);
		expect(bins.reduce((n, b) => n + b.area, 0)).toBe(50);
	});

	it("descarta casi blancos y casi negros salvo keepNeutrals", () => {
		const img = image([
			[RED, 40],
			[WHITE, 100],
			[BLACK, 100],
		]);
		expect(quantize(img).reduce((n, b) => n + b.area, 0)).toBe(40);
		expect(quantize(img, 4, true).reduce((n, b) => n + b.area, 0)).toBe(240);
	});

	it("acepta RGB de 3 canales", () => {
		const bins = quantize(new Uint8Array([...RED, ...RED, ...BLUE]), 3);
		expect(bins.reduce((n, b) => n + b.area, 0)).toBe(3);
	});
});

describe("pickColors", () => {
	it("devuelve a lo sumo 3 colores distintos, ordenados por area", () => {
		const img = image([
			[BLUE, 500],
			[YELLOW, 300],
			[RED, 150],
			[[30, 140, 60], 100],
		]);
		const picked = pickColors(quantize(img));
		expect(picked).toHaveLength(3);
		expect(picked[0].area).toBeGreaterThanOrEqual(picked[1].area);
		expect(picked[1].area).toBeGreaterThanOrEqual(picked[2].area);
	});

	it("descarta manchas diminutas", () => {
		const picked = pickColors(
			quantize(
				image([
					[BLUE, 1000],
					[RED, 10],
				]),
			),
		);
		expect(picked).toHaveLength(1);
	});

	it("fusiona colores perceptualmente parecidos", () => {
		const img = image([
			[RED, 500],
			[[224, 34, 44], 400],
			[[214, 28, 38], 300],
		]);
		expect(pickColors(quantize(img))).toHaveLength(1);
	});

	it("sin candidatos devuelve vacio", () => {
		expect(pickColors([])).toEqual([]);
	});
});

describe("dominantColors", () => {
	it("escudo bicolor: azul y amarillo, primero el de mayor area", () => {
		const r = dominantColors(
			image([
				[BLUE, 700],
				[YELLOW, 300],
			]),
		);
		expect(r.colors).toHaveLength(2);
		const [primary, secondary] = [hexToRgb(r.primary), hexToRgb(r.secondary)];
		expect(colorDistance(primary, BLUE)).toBeLessThan(5);
		expect(colorDistance(secondary, YELLOW)).toBeLessThan(5);
	});

	it("ignora el fondo transparente y los bordes blancos/negros", () => {
		const r = dominantColors(
			image([
				[RED, 400],
				[WHITE, 300],
				[BLACK, 200],
				[[0, 0, 0], 5000, 0],
			]),
		);
		expect(r.colors).toHaveLength(1);
		expect(colorDistance(hexToRgb(r.primary), RED)).toBeLessThan(5);
		expect(r.secondary).toBe(r.primary);
	});

	it("blanquinegro: usa blanco y negro", () => {
		const r = dominantColors(
			image([
				[WHITE, 500],
				[BLACK, 500],
			]),
		);
		expect(r.colors.sort()).toEqual(["#000000", "#ffffff"]);
	});

	it("imagen totalmente transparente: cae a blanco", () => {
		const r = dominantColors(image([[RED, 100, 0]]));
		expect(r).toEqual({
			colors: ["#ffffff"],
			primary: "#ffffff",
			secondary: "#ffffff",
		});
	});
});

describe("getTeamColors / getCrestSrc", () => {
	it("devuelve los colores de un equipo conocido", () => {
		const c = getTeamColors("river-plate");
		expect(c.colors.length).toBeGreaterThanOrEqual(1);
		expect(c.colors.length).toBeLessThanOrEqual(3);
		expect(c.primary).toBe(c.colors[0]);
		expect(c.colors[0]).toMatch(/^#[0-9a-f]{6}$/);
	});

	it("fallback seguro para slug desconocido, vacio o prototipo", () => {
		for (const s of [
			"no-existe",
			"",
			null,
			undefined,
			"constructor",
			"__proto__",
		]) {
			const c = getTeamColors(s);
			expect(c.colors.length).toBeGreaterThan(0);
			expect(c.primary).toMatch(/^#[0-9a-f]{6}$/);
		}
		expect(getCrestSrc("constructor")).toBeNull();
	});

	it("getCrestSrc da la ruta solo si hay escudo", () => {
		expect(getCrestSrc("boca-juniors")).toBe("/crests/boca-juniors.webp");
		expect(getCrestSrc("no-existe")).toBeNull();
	});

	it("getCrestHdSrc da la ruta HD solo si hay escudo", () => {
		expect(getCrestHdSrc("boca-juniors")).toBe("/crests/hd/boca-juniors.webp");
		expect(getCrestHdSrc("no-existe")).toBeNull();
		expect(getCrestHdSrc("constructor")).toBeNull();
		expect(getCrestHdSrc(null)).toBeNull();
		expect(getCrestHdSrc(undefined)).toBeNull();
	});
});
