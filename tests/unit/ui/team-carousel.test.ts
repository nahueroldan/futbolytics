import { describe, expect, it } from "vitest";
import { contrastRatio, parseHex } from "@/lib/contrast";
import {
	cardDistance,
	cardTransform,
	DESKTOP_PARAMS,
	focusSlope,
	focusX,
	MAX_ROTATE,
	MIN_OPACITY,
	MIN_SCALE,
	MOBILE_PARAMS,
	nameSize,
	nearestIndex,
	padPosition,
	scrollForIndex,
	snapMargin,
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

describe("foco del carrusel (primera y ultima carta sin hueco)", () => {
	// 1440 de ancho, contenido a 144px, carta de 374 + hueco de 20, 30 cartas.
	const W = 1440;
	const inset = 144;
	const w = 374;
	const pitch = 394;
	const n = 30;
	const scrollMax = inset * 2 + n * w + (n - 1) * 20 - W;
	const k = focusSlope(W, inset, w, scrollMax);

	it("scroll 0: el foco esta sobre la primera carta (alineada al margen)", () => {
		expect(focusX(0, inset, w, k)).toBe(inset + w / 2);
	});

	it("scroll maximo: el foco esta sobre la ultima carta, a un margen del borde derecho", () => {
		expect(focusX(scrollMax, inset, w, k)).toBeCloseTo(W - inset - w / 2, 6);
		// La ultima carta, con el scroll maximo, termina en W - inset.
		const lastLeft = inset + (n - 1) * pitch;
		expect(lastLeft + w - scrollMax).toBeCloseTo(W - inset, 6);
	});

	it("la carta del medio queda centrada", () => {
		const s = scrollMax / 2;
		expect(focusX(s, inset, w, k)).toBeCloseTo(W / 2, 6);
	});

	it("scrollForIndex lleva cada carta al foco y la ultima al scroll maximo", () => {
		for (const i of [0, 1, 7, 15, n - 1]) {
			const s = scrollForIndex(i, pitch, k);
			const center = inset + i * pitch + w / 2;
			expect(center - s).toBeCloseTo(focusX(s, inset, w, k), 6);
		}
		expect(scrollForIndex(0, pitch, k)).toBe(0);
		expect(scrollForIndex(n - 1, pitch, k)).toBeCloseTo(scrollMax, 6);
	});

	it("snapMargin deja el centro del area de snap en scrollForIndex + mitad del ancho", () => {
		for (const i of [0, 3, n - 1]) {
			const center = inset + i * pitch + w / 2;
			const mr = snapMargin(i, pitch, inset, w, W, k);
			// Area = caja + margen derecho: su centro se corre mr / 2.
			expect(center + mr / 2 - W / 2).toBeCloseTo(
				scrollForIndex(i, pitch, k),
				6,
			);
		}
	});

	it("movil (carta centrada) o sin scroll: pendiente 0 y foco fijo", () => {
		expect(focusSlope(390, (390 - 280) / 2, 280, 5000)).toBeCloseTo(0, 9);
		expect(focusSlope(1440, 144, 374, 0)).toBe(0);
		expect(focusSlope(1440, 144, 374, -5)).toBe(0);
	});
});
