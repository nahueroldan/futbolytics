import { contrastRatio, parseHex } from "@/lib/contrast";
import type { KitPattern } from "@/lib/teams";
import { NEUTRAL_COLOR, normalizeColors } from "@/lib/ui/match-card";
import { patternPaint } from "@/lib/ui/pattern-paint";

/** Texto de la carta: blanco o negro, el que mejor se lee sobre el color principal. */
export const INK_LIGHT = "#ffffff";
export const INK_DARK = "#000000";
/** Minimo WCAG AA para texto normal. */
export const CARD_MIN_CONTRAST = 4.5;

export interface JerseyCard {
	/** Color del texto (`#ffffff` o `#000000`): siempre >= 4.58:1 sobre `body`. */
	ink: string;
	/** Cuerpo plano de la carta (donde va todo el texto): el color principal del club. */
	body: string;
	/**
	 * Fondo CSS plano (cortes duros) del marco de la carta: el diseno de la
	 * camiseta (rayas, franja, banda o mitades) o, en camisetas lisas, el color
	 * secundario como filete. Nunca lleva texto encima.
	 */
	trim: string;
	/** Canto (grosor) de la carta: el color principal oscurecido. */
	edge: string;
}

function flat(color: string): string {
	return `linear-gradient(${color}, ${color})`;
}

function ratio(ink: string, bg: string): number {
	return contrastRatio(parseHex(ink), parseHex(bg));
}

/** Blanco o negro, el de mayor contraste sobre `bg` (siempre >= 4.58:1). */
export function inkOn(bg: string): string {
	return ratio(INK_LIGHT, bg) >= ratio(INK_DARK, bg) ? INK_LIGHT : INK_DARK;
}

/** Color principal oscurecido al 45% (canto de la carta). */
export function edgeColor(
	colors: readonly string[] | null | undefined,
): string {
	const [r, g, b] = parseHex(normalizeColors(colors)[0] ?? NEUTRAL_COLOR);
	const hex = [r, g, b]
		.map((v) =>
			Math.round(v * 0.45)
				.toString(16)
				.padStart(2, "0"),
		)
		.join("");
	return `#${hex}`;
}

/**
 * Colores de la carta de jugador. Todo el texto va sobre un cuerpo plano del
 * color principal (tinta blanca o negra por contraste, AA garantizado sin
 * importar los colores del club) y el diseno de la camiseta queda como marco:
 * asi las rayas nunca quedan detras de una letra.
 */
export function jerseyCard(
	colors: readonly string[] | null | undefined,
	pattern: KitPattern | null | undefined,
): JerseyCard {
	const list = normalizeColors(colors);
	const body = list[0] ?? NEUTRAL_COLOR;
	const second = list[1] ?? body;
	return {
		ink: inkOn(body),
		body,
		trim:
			pattern && pattern !== "solid"
				? patternPaint(colors, pattern)
				: flat(second),
		edge: edgeColor(colors),
	};
}
