import { describe, expect, it } from "vitest";
import { contrastRatio, parseHex } from "@/lib/contrast";
import {
	type CarouselGeometry,
	cardDistance,
	cardTransform,
	carouselName,
	DESKTOP_PARAMS,
	focusForIndex,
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

describe("foco del carrusel (extremos al margen, el resto centrado)", () => {
	const geo = (
		n: number,
		W: number,
		inset: number,
		w: number,
	): CarouselGeometry => ({
		count: n,
		viewport: W,
		inset,
		itemWidth: w,
		pitch: w + 20,
	});
	const scrollMax = (g: CarouselGeometry) =>
		g.inset * 2 + g.count * g.itemWidth + (g.count - 1) * 20 - g.viewport;
	// Centro de la carta i en pantalla cuando es la activa.
	const screenCenter = (i: number, g: CarouselGeometry) =>
		g.inset + i * g.pitch + g.itemWidth / 2 - scrollForIndex(i, g);

	for (const [W, inset, w] of [
		[1440, 160, 374],
		[1920, 448, 499],
		[1024, 16, 304],
	] as const) {
		for (const n of [30, 6, 3]) {
			it(`n=${n} a ${W}: medios centrados, extremos al margen`, () => {
				const g = geo(n, W, inset, w);
				for (let i = 2; i <= n - 3; i++) {
					expect(screenCenter(i, g)).toBeCloseTo(W / 2, 6);
				}
				expect(screenCenter(0, g)).toBeCloseTo(inset + w / 2, 6);
				expect(screenCenter(n - 1, g)).toBeCloseTo(W - inset - w / 2, 6);
				expect(scrollForIndex(0, g)).toBeCloseTo(0, 6);
				if (n > 1) {
					expect(scrollForIndex(n - 1, g)).toBeCloseTo(scrollMax(g), 6);
				}
			});
		}
	}

	it("la segunda y la anteultima interpolan entre margen y centro", () => {
		const g = geo(30, 1440, 160, 374);
		const edge = 160 + 187;
		expect(focusForIndex(1, g)).toBeCloseTo((edge + 720) / 2, 6);
		expect(focusForIndex(28, g)).toBeCloseTo((1440 - edge + 720) / 2, 6);
	});

	it("focusX interpola entre focos y coincide con el foco de cada carta", () => {
		const g = geo(30, 1440, 160, 374);
		for (const i of [0, 1, 2, 15, 28, 29]) {
			expect(focusX(scrollForIndex(i, g), g)).toBeCloseTo(
				focusForIndex(i, g),
				6,
			);
		}
		const mid = (scrollForIndex(0, g) + scrollForIndex(1, g)) / 2;
		expect(focusX(mid, g)).toBeCloseTo(
			(focusForIndex(0, g) + focusForIndex(1, g)) / 2,
			6,
		);
		expect(focusX(-50, g)).toBe(focusForIndex(0, g));
		expect(focusX(1e6, g)).toBe(focusForIndex(29, g));
	});

	it("snapMargin deja el centro del area de snap en scrollForIndex + mitad del ancho", () => {
		const g = geo(30, 1440, 160, 374);
		for (const i of [0, 1, 3, 29]) {
			const center = g.inset + i * g.pitch + g.itemWidth / 2;
			const mr = snapMargin(i, g);
			expect(center + mr / 2 - 720).toBeCloseTo(scrollForIndex(i, g), 6);
		}
	});

	it("movil (carta centrada): todas centradas y margenes de snap 0", () => {
		const g = geo(30, 390, (390 - 280) / 2, 280);
		for (let i = 0; i < 30; i++) {
			expect(screenCenter(i, g)).toBeCloseTo(195, 6);
			expect(snapMargin(i, g)).toBeCloseTo(0, 6);
		}
	});
});

describe("carouselName", () => {
	it("abrevia solo el nombre que no entra a 12px y deja el resto igual", () => {
		expect(carouselName("Central Córdoba (Santiago del Estero)")).toBe(
			"Central Córdoba (SdE)",
		);
		expect(carouselName("Boca Juniors")).toBe("Boca Juniors");
	});
});
