import {
	contrastRatio,
	luminance,
	mix,
	parseHex,
	type Rgb,
} from "@/lib/contrast";
import { rgbToHex } from "@/lib/teams/color-utils";
import {
	AA,
	DARK_TEXT,
	type EdgeKind,
	LIGHT_TEXT,
	normalizeColors,
} from "@/lib/ui/match-card";

/**
 * Fondo de las tarjetas con texto (campeon, lider anual, lideres de zona).
 * Nunca hay una placa detras de los datos: la legibilidad sale del propio
 * degradado. Es diagonal; el extremo donde va el texto se OSCURECE (azul casi
 * negro) hasta llegar a AA con texto blanco, o se ACLARA hasta llegar a AA con
 * texto oscuro cuando el color del club es claro (Racing, Belgrano); el
 * extremo del escudo queda con el color vivo del club. El contraste se mide en
 * el peor punto del tramo que queda bajo el texto, en varios tamanos de tarjeta.
 */
export const CARD_ANGLE = 115;
/** Objetivo de diseno (con margen sobre el piso AA de 4.5). */
export const TARGET = 5;
/** Azul casi negro con el que se oscurece. */
const DEEP: Rgb = [4, 10, 24];
const WHITE: Rgb = [255, 255, 255];
/** Un color claro necesita mas que este % de oscurecimiento: se pasa a texto oscuro. */
const MAX_DARKEN_PCT = 35;
/** Un color claro que con texto oscuro necesita menos que esto de aclarado se queda con texto oscuro. */
const MAX_LIGHTEN_PCT = 10;

/** Tarjeta de ejemplo: ancho, alto y hasta donde llega el texto (px desde la izquierda). */
export interface Box {
	w: number;
	h: number;
	textRight: number;
}

/** Ancho aproximado que ocupa el escudo mas su aire a la derecha (el texto termina antes). */
const CREST_ZONE = 110;
const TEXT_MAX = 520;
const box = (w: number, h: number): Box => ({
	w,
	h,
	textRight: Math.min(w - CREST_ZONE, TEXT_MAX),
});
/** Tamanos donde se mide el peor punto: movil angosto, movil, tablet y desktop. */
export const BOXES: readonly Box[] = [
	box(288, 200),
	box(343, 190),
	box(420, 170),
	box(600, 170),
	box(1000, 160),
	box(1240, 150),
];

/** Posicion (0 a 1) de un punto del recuadro sobre la linea del `linear-gradient(angle)`. */
export function gradientT(
	x: number,
	y: number,
	b: { w: number; h: number },
	angle = CARD_ANGLE,
): number {
	const a = (angle * Math.PI) / 180;
	const sx = Math.sin(a);
	const sy = -Math.cos(a);
	const len = Math.abs(b.w * sx) + Math.abs(b.h * sy);
	return 0.5 + ((x - b.w / 2) * sx + (y - b.h / 2) * sy) / len;
}

export interface Stop {
	t: number;
	rgb: Rgb;
}

/** Color del degradado en `t` (interpolacion sRGB entre paradas, como el navegador). */
export function colorAt(stops: readonly Stop[], t: number): Rgb {
	if (t <= stops[0].t) return stops[0].rgb;
	for (let i = 1; i < stops.length; i++) {
		if (t <= stops[i].t) {
			const a = stops[i - 1];
			const b = stops[i];
			const k = b.t === a.t ? 1 : (t - a.t) / (b.t - a.t);
			return mix(b.rgb, k * 100, a.rgb);
		}
	}
	return stops[stops.length - 1].rgb;
}

/** Peor contraste de `text` contra el degradado, en el tramo que queda bajo el texto de cada recuadro. */
export function worstUnderText(
	stops: readonly Stop[],
	text: Rgb,
	boxes: readonly Box[] = BOXES,
	angle = CARD_ANGLE,
): number {
	let worst = Number.POSITIVE_INFINITY;
	for (const b of boxes) {
		const t0 = gradientT(0, 0, b, angle);
		const t1 = gradientT(b.textRight, b.h, b, angle);
		const lo = Math.min(t0, t1);
		const hi = Math.max(t0, t1);
		for (let i = 0; i <= 16; i++) {
			const c = colorAt(stops, lo + ((hi - lo) * i) / 16);
			worst = Math.min(worst, contrastRatio(text, c));
		}
	}
	return worst;
}

const lum = (h: string) => luminance(parseHex(h));

/** Blanco o casi blanco, o negro o casi negro: no sirven de base ni de color vivo. */
export function isExtreme(hex: string): boolean {
	const l = lum(hex);
	return l > 0.85 || l < 0.012;
}

/** Menor % de `toward` que hay que mezclar en `base` para llegar a `target` contra `text` (100 si no llega). */
export function pctToContrast(
	base: Rgb,
	toward: Rgb,
	text: Rgb,
	target = TARGET,
): number {
	for (let p = 0; p <= 100; p++) {
		if (contrastRatio(text, mix(toward, p, base)) >= target) return p;
	}
	return 100;
}

/** Aclara un color casi negro para que el escudo se distinga (negro puro -> gris oscuro). */
export function liftDark(hex: string): string {
	const l = lum(hex);
	if (l >= 0.03) return hex;
	return rgbToHex(mix(WHITE, 30, parseHex(hex)));
}

/**
 * Contorno estatico del escudo (drop-shadow fino, sin animar): claro sobre
 * fondos oscuros, oscuro sobre fondos claros, segun la luminancia del fondo
 * donde se apoya.
 */
export function edgeFor(bg: Rgb): EdgeKind {
	return luminance(bg) < 0.3 ? "light" : "dark";
}

export interface CardPaint {
	/** `linear-gradient(...)` listo para `background`. */
	background: string;
	/** Color del texto (`#rrggbb`). */
	color: string;
	mode: "light" | "dark";
	/** Color del extremo del texto (oscurecido o aclarado). */
	textSide: string;
	/** Color vivo del extremo del escudo. */
	vivid: string;
	/** Donde empieza la rampa hacia el color vivo (0 a 1 sobre la linea del degradado). */
	rampStart: number;
	/** Peor contraste del texto sobre el degradado, medido en `BOXES`. */
	minContrast: number;
	edge: EdgeKind;
	/** Color del resplandor del escudo (`rgb(r g b / a)`): el segundo color del club si es cromatico, si no, blanco. */
	halo: string;
}

interface Pick {
	mode: "light" | "dark";
	base: string;
	side: Rgb;
}

/** Elige el color base del lado del texto y de que modo (texto blanco o texto oscuro). */
function pickSide(list: string[]): Pick {
	const text = {
		light: parseHex(LIGHT_TEXT),
		dark: parseHex(DARK_TEXT),
	};
	const usable = list.filter((c) => !(lum(c) > 0.85));
	const pool = usable.length > 0 ? usable : list;
	// 1) en orden de color del club: texto blanco si necesita poco oscurecimiento;
	//    texto oscuro si el color ya lo admite casi tal cual (colores claros)
	for (const base of pool) {
		const rgb = parseHex(base);
		const p = pctToContrast(rgb, DEEP, text.light);
		if (p <= MAX_DARKEN_PCT) {
			return { mode: "light", base, side: mix(DEEP, p, rgb) };
		}
		const d = pctToContrast(rgb, WHITE, text.dark);
		if (d <= MAX_LIGHTEN_PCT) {
			return { mode: "dark", base, side: mix(WHITE, d, rgb) };
		}
	}
	// 2) si todos son claros: texto oscuro sobre el color aclarado lo minimo
	let best: Pick | null = null;
	let bestPct = 101;
	for (const base of pool) {
		const rgb = parseHex(base);
		const p = pctToContrast(rgb, WHITE, text.dark);
		if (p < bestPct) {
			bestPct = p;
			best = { mode: "dark", base, side: mix(WHITE, p, rgb) };
		}
	}
	return best as Pick;
}

const toHex = (rgb: Rgb) => rgbToHex(rgb);

/**
 * Pintura de una tarjeta con texto: degradado a 115 grados con el extremo del
 * texto oscurecido/aclarado hasta AA y el extremo del escudo en el color vivo
 * del club. La rampa arranca lo mas temprano posible sin que el peor punto
 * bajo el texto baje de AA (con margen). Sin colores: neutro.
 */
export function cardPaint(
	colors: readonly string[] | null | undefined,
	boxes: readonly Box[] = BOXES,
): CardPaint {
	const list = normalizeColors(colors);
	const pick = pickSide(list);
	const textHex = pick.mode === "light" ? LIGHT_TEXT : DARK_TEXT;
	const text = parseHex(textHex);
	const vividHex = liftDark(pick.base);
	const vivid = parseHex(vividHex);
	const side = pick.side;
	// Segundo color cromatico del club (no blanco ni negro): acento del resplandor.
	const accent = list.find((c) => c !== pick.base && !isExtreme(c));

	const stopsAt = (s: number): Stop[] => [
		{ t: 0, rgb: side },
		{ t: s, rgb: side },
		{ t: 1, rgb: vivid },
	];
	let rampStart = 0.4;
	let minContrast = worstUnderText(stopsAt(rampStart), text, boxes);
	while (minContrast < AA + 0.2 && rampStart < 0.98) {
		rampStart = Math.round((rampStart + 0.02) * 100) / 100;
		minContrast = worstUnderText(stopsAt(rampStart), text, boxes);
	}
	const pct = Math.round(rampStart * 100);
	const background =
		toHex(side) === vividHex
			? vividHex
			: `linear-gradient(${CARD_ANGLE}deg, ${toHex(side)} 0%, ${toHex(side)} ${pct}%, ${vividHex} 100%)`;
	const [r, g, b] = parseHex(accent ?? "#ffffff");
	return {
		background,
		color: textHex,
		mode: pick.mode,
		textSide: toHex(side),
		vivid: vividHex,
		rampStart,
		minContrast,
		edge: edgeFor(vivid),
		halo: `rgb(${r} ${g} ${b} / 0.5)`,
	};
}
