import { describe, expect, it } from "vitest";
import { contrastRatio, parseHex } from "@/lib/contrast";
import {
	cardDistance,
	cardTransform,
	DESKTOP_PARAMS,
	MAX_ROTATE,
	MIN_OPACITY,
	MIN_SCALE,
	MOBILE_PARAMS,
	nameSize,
	nearestIndex,
	padPosition,
} from "@/lib/ui/team-carousel";

describe("cardTransform", () => {
	it("centrada: de frente, sin escala ni opacidad", () => {
		const c = cardTransform(0);
		expect(c.rotate).toBe(0);
		expect(c.scale).toBe(1);
		expect(c.opacity).toBe(1);
		expect(c.transform).toContain("rotateY(0deg)");
	});

	it("a la derecha gira en negativo y a la izquierda en positivo (miran al centro)", () => {
		expect(cardTransform(1).rotate).toBe(-MAX_ROTATE);
		expect(cardTransform(-1).rotate).toBe(MAX_ROTATE);
	});

	it("a una carta o mas se queda en el maximo (no se deforma ni sigue girando)", () => {
		for (const d of [1, 2.5, -4]) {
			const c = cardTransform(d);
			expect(Math.abs(c.rotate)).toBe(MAX_ROTATE);
			expect(c.scale).toBe(MIN_SCALE);
			expect(c.opacity).toBe(MIN_OPACITY);
		}
	});

	it("es continua entre el centro y la vecina", () => {
		const half = cardTransform(0.5);
		expect(half.rotate).toBe(-MAX_ROTATE / 2);
		expect(half.scale).toBeGreaterThan(MIN_SCALE);
		expect(half.scale).toBeLessThan(1);
	});

	it("solo rotateY y scale (sin skew, curvado ni translate)", () => {
		expect(cardTransform(0.3).transform).toMatch(
			/^perspective\(\d+px\) rotateY\(-?[\d.]+deg\) scale\([\d.]+\)$/,
		);
	});

	it("distancia no finita: como centrada", () => {
		expect(cardTransform(Number.NaN).rotate).toBe(0);
	});
});

describe("cardTransform: parametros de escritorio", () => {
	it("movil por defecto: sin parametros usa el giro de siempre", () => {
		expect(MOBILE_PARAMS).toEqual({
			maxRotate: MAX_ROTATE,
			minScale: MIN_SCALE,
		});
		expect(cardTransform(1)).toEqual(cardTransform(1, MOBILE_PARAMS));
	});
	it("escritorio: las laterales giran menos y se achican menos", () => {
		expect(DESKTOP_PARAMS.maxRotate).toBeLessThan(MAX_ROTATE);
		expect(DESKTOP_PARAMS.minScale).toBeGreaterThan(MIN_SCALE);
		const c = cardTransform(1, DESKTOP_PARAMS);
		expect(c.rotate).toBe(-DESKTOP_PARAMS.maxRotate);
		expect(c.scale).toBe(DESKTOP_PARAMS.minScale);
		expect(cardTransform(-3, DESKTOP_PARAMS).rotate).toBe(
			DESKTOP_PARAMS.maxRotate,
		);
	});
	it("centrada sigue de frente con cualquier parametro", () => {
		const c = cardTransform(0, DESKTOP_PARAMS);
		expect(c.rotate).toBe(0);
		expect(c.scale).toBe(1);
	});
});

describe("cardDistance / nearestIndex", () => {
	it("mide en pasos de carta", () => {
		expect(cardDistance(500, 500, 300)).toBe(0);
		expect(cardDistance(800, 500, 300)).toBe(1);
		expect(cardDistance(200, 500, 300)).toBe(-1);
		expect(cardDistance(800, 500, 0)).toBe(0);
	});
	it("elige la mas cercana al centro", () => {
		expect(nearestIndex([-2, -1.1, 0.2, 0.9])).toBe(2);
		expect(nearestIndex([])).toBe(-1);
	});
});

describe("padPosition", () => {
	it("rellena con ceros", () => {
		expect(padPosition(1)).toBe("001");
		expect(padPosition(28)).toBe("028");
		expect(padPosition(100)).toBe("100");
		expect(padPosition(1234)).toBe("1234");
	});
	it("sin dato: guiones", () => {
		expect(padPosition(null)).toBe("---");
		expect(padPosition(undefined)).toBe("---");
		expect(padPosition(Number.NaN)).toBe("---");
	});
});

describe("nameSize", () => {
	it("nombres cortos: tope; largos: mas chico", () => {
		expect(nameSize("Boca")).toBe(6.4);
		expect(nameSize("Independiente Rivadavia")).toBeLessThan(6.4);
		expect(nameSize("Independiente Rivadavia")).toBeGreaterThan(4);
	});
});

describe("contraste de la placa", () => {
	it("gris de la carta sobre #1a1a1a cumple AA (>= 4.5)", () => {
		expect(
			contrastRatio(parseHex("#a3a3a3"), parseHex("#1a1a1a")),
		).toBeGreaterThanOrEqual(4.5);
		expect(
			contrastRatio(parseHex("#ffffff"), parseHex("#1a1a1a")),
		).toBeGreaterThanOrEqual(4.5);
	});
});
