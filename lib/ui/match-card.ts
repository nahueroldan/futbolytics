import { luminance, mix, parseHex, type Rgb } from "@/lib/contrast";
import { rgbToHex } from "@/lib/teams/color-utils";

/** Texto sobre las tarjetas con degradado: blanco u oscuro segun el fondo. */
export const LIGHT_TEXT = "#ffffff";
export const DARK_TEXT = "#0b1410";
/** Fondo neutro para equipos sin colores calculados. */
export const NEUTRAL_COLOR = "#3a4640";
export const AA = 4.5;

const HEX = /^#[0-9a-f]{6}$/i;

/** Hasta 3 colores `#rrggbb` validos, en el orden dado; sin ninguno, el neutro. */
export function normalizeColors(
	colors: readonly string[] | null | undefined,
): string[] {
	const valid = (colors ?? []).filter((c) => HEX.test(c)).slice(0, 3);
	return valid.length > 0 ? valid : [NEUTRAL_COLOR];
}

const WHITE: Rgb = [255, 255, 255];
const BLACK: Rgb = [0, 0, 0];

/** Blanco o casi blanco, o negro o casi negro. */
function extreme(hex: string): boolean {
	const l = luminance(parseHex(hex));
	return l > 0.85 || l < 0.012;
}

export type EdgeKind = "light" | "dark";

export interface HalfPaint {
	/** Fondo CSS de la mitad: dos bloques planos con corte diagonal (dos colores cromaticos) o degradado tonal de uno solo. */
	background: string;
	/** Contorno estatico del escudo: claro sobre fondos oscuros, oscuro sobre claros. */
	edge: EdgeKind;
}

/**
 * Fondo de una mitad de la tarjeta versus (solo lleva el escudo, ningun
 * texto). Dos colores cromaticos: dos bloques planos con corte diagonal a
 * 135 grados (un degradado entre ambos ensucia tonos como el verde oliva o el
 * rosa). Si el segundo es
 * blanco o negro (o hay un solo color), degradado tonal del color principal
 * (un poco mas claro arriba, mas oscuro abajo): el escudo se distingue mejor
 * que sobre un tramo blanco. Un color casi negro se aclara a un gris oscuro.
 * `edge` indica el contorno del escudo segun la luminancia media del fondo.
 */
export function halfPaint(
	colors: readonly string[] | null | undefined,
): HalfPaint {
	const list = normalizeColors(colors);
	const first = list[0];
	const second = list[1];
	let stops: string[];
	let background: string | null = null;
	if (second && !extreme(second) && !extreme(first)) {
		stops = [first, second];
		background = `linear-gradient(135deg, ${first} 0 50%, ${second} 50% 100%)`;
	} else {
		let base = parseHex(first);
		if (extreme(first) && second && !extreme(second)) base = parseHex(second);
		else if (luminance(base) < 0.03) base = mix(WHITE, 30, base);
		else if (luminance(base) > 0.85) base = mix(BLACK, 25, base);
		stops = [
			rgbToHex(mix(WHITE, 14, base)),
			rgbToHex(base),
			rgbToHex(mix(BLACK, 22, base)),
		];
	}
	const mid = mix(parseHex(stops[stops.length - 1]), 50, parseHex(stops[0]));
	return {
		background: background ?? `linear-gradient(135deg, ${stops.join(", ")})`,
		edge: luminance(mid) < 0.3 ? "light" : "dark",
	};
}

export interface StripParts {
	/** Dia legible con la primera letra en mayuscula ("Dom, 29 nov"). */
	day: string;
	/** Hora `HH:mm` (obligatoria: sin dato queda `--:--`). */
	time: string;
	/** Fase: Octavos, Cuartos o Fecha N. */
	tag: string;
}

const TIME = /^\d{1,2}:\d{2}$/;

/** Compone las partes de la franja inferior de la tarjeta versus (dia, hora, fase). */
export function stripParts(input: {
	day: string;
	time: string;
	tag: string;
}): StripParts {
	const day = input.day.trim();
	return {
		day: day.charAt(0).toLocaleUpperCase() + day.slice(1),
		time: TIME.test(input.time.trim()) ? input.time.trim() : "--:--",
		tag: input.tag.trim(),
	};
}

/**
 * Columnas de la grilla de tarjetas: el maximo pedido, salvo 2 o 4 tarjetas
 * (en 3 columnas dejarian una huerfana o una fila de una sola): usan 2.
 */
export function gridColumns(count: number, max: 2 | 3 = 3): 1 | 2 | 3 {
	if (count <= 1) return 1;
	if (max === 2 || count === 2 || count === 4) return 2;
	return 3;
}
