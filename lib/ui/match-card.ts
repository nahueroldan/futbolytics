import { contrastRatio, mix, parseHex, type Rgb } from "@/lib/contrast";

/** Texto sobre cada mitad: claro u oscuro segun el color o gradiente del escudo. */
export const LIGHT_TEXT = "#ffffff";
export const DARK_TEXT = "#0b1410";
/** Fondo neutro para equipos sin colores calculados. */
export const NEUTRAL_COLOR = "#3a4640";
/** Placa semitransparente (color + opacidad) detras del nombre cuando ningun texto llega a AA solo. */
export const PLATE_RGB: Rgb = [6, 20, 13];
export const PLATE_ALPHA = 0.8;
export const AA = 4.5;

const HEX = /^#[0-9a-f]{6}$/i;

/** Hasta 3 colores `#rrggbb` validos, en el orden dado; sin ninguno, el neutro. */
export function normalizeColors(
	colors: readonly string[] | null | undefined,
): string[] {
	const valid = (colors ?? []).filter((c) => HEX.test(c)).slice(0, 3);
	return valid.length > 0 ? valid : [NEUTRAL_COLOR];
}

/** Fondo CSS de una mitad: color plano con 1 color, `linear-gradient` con 2 o 3 (en orden). */
export function buildHalfBackground(
	colors: readonly string[] | null | undefined,
	angle = 135,
): string {
	const list = normalizeColors(colors);
	if (list.length === 1) return list[0];
	return `linear-gradient(${angle}deg, ${list.join(", ")})`;
}

/** Puntos de color del gradiente (interpolacion sRGB, paradas equiespaciadas). */
export function sampleHalf(
	colors: readonly string[] | null | undefined,
	steps = 12,
): Rgb[] {
	const list = normalizeColors(colors).map(parseHex);
	if (list.length === 1) return [list[0]];
	const out: Rgb[] = [];
	const seg = list.length - 1;
	for (let i = 0; i <= steps; i++) {
		const t = (i / steps) * seg;
		const k = Math.min(Math.floor(t), seg - 1);
		out.push(mix(list[k + 1], (t - k) * 100, list[k]));
	}
	return out;
}

export interface HalfStyle {
	background: string;
	/** Color del texto (`#rrggbb`). */
	color: string;
	/** Placa detras del nombre, `rgb(r g b / a)`, o null si el texto solo ya llega a AA. */
	plate: string | null;
	/** Peor contraste del texto elegido sobre el fondo (con la placa si hay). */
	minContrast: number;
}

function worstContrast(text: Rgb, backgrounds: Rgb[]): number {
	return Math.min(...backgrounds.map((b) => contrastRatio(text, b)));
}

/**
 * Elige el color de texto de una mitad. Prueba texto claro y oscuro contra
 * todo el gradiente y se queda con el de mejor peor-caso. Si ese peor caso no
 * llega a AA (un tramo claro o blanco en la mitad), agrega una placa oscura
 * semitransparente con texto claro: sobre cualquier fondo queda >= 4.5.
 */
export function halfStyle(
	colors: readonly string[] | null | undefined,
	angle = 135,
): HalfStyle {
	const samples = sampleHalf(colors);
	const light = parseHex(LIGHT_TEXT);
	const dark = parseHex(DARK_TEXT);
	const lightMin = worstContrast(light, samples);
	const darkMin = worstContrast(dark, samples);
	const background = buildHalfBackground(colors, angle);
	const best =
		lightMin >= darkMin
			? { c: LIGHT_TEXT, min: lightMin }
			: { c: DARK_TEXT, min: darkMin };
	if (best.min >= AA) {
		return { background, color: best.c, plate: null, minContrast: best.min };
	}
	const plated = samples.map((s) => mix(PLATE_RGB, PLATE_ALPHA * 100, s));
	return {
		background,
		color: LIGHT_TEXT,
		plate: `rgb(${PLATE_RGB.join(" ")} / ${PLATE_ALPHA})`,
		minContrast: worstContrast(light, plated),
	};
}
