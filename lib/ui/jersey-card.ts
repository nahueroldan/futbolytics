import { contrastRatio, parseHex } from "@/lib/contrast";
import type { KitPattern } from "@/lib/teams";
import { NEUTRAL_COLOR, normalizeColors } from "@/lib/ui/match-card";

/** Texto de la carta: blanco o negro, el que mejor se lee sobre el color de la camiseta. */
export const INK_LIGHT = "#ffffff";
export const INK_DARK = "#000000";
/** Minimo WCAG AA para texto normal. */
export const CARD_MIN_CONTRAST = 4.5;

export interface JerseyInk {
	/** Color del texto de la carta (`#ffffff` o `#000000`). */
	ink: string;
	/**
	 * Color plano de la placa donde va el texto cuando ninguna tinta alcanza AA
	 * sobre TODOS los colores de la camiseta (p. ej. amarillo y azul); `null` si
	 * el texto puede ir directo sobre el diseno de la camiseta.
	 */
	plate: string | null;
}

/** Colores que realmente pinta `patternPaint` para ese diseno (liso = solo el principal). */
export function paintColors(
	colors: readonly string[] | null | undefined,
	pattern: KitPattern | null | undefined,
): string[] {
	const list = normalizeColors(colors);
	const a = list[0] ?? NEUTRAL_COLOR;
	const b = list[1] ?? a;
	return pattern === "solid" || !pattern || a === b ? [a] : [a, b];
}

function worst(ink: string, bgs: readonly string[]): number {
	const fg = parseHex(ink);
	return Math.min(...bgs.map((bg) => contrastRatio(fg, parseHex(bg))));
}

/**
 * Tinta y placa de la carta de jugador. Elige blanco o negro por el peor
 * contraste contra los colores de la camiseta; si ninguno llega a 4.5:1 sobre
 * todos (el texto cae sobre cualquier raya), el texto va sobre una placa plana
 * del color principal, donde blanco o negro siempre llegan a >= 4.58:1.
 */
export function jerseyInk(
	colors: readonly string[] | null | undefined,
	pattern: KitPattern | null | undefined,
): JerseyInk {
	const bgs = paintColors(colors, pattern);
	const light = worst(INK_LIGHT, bgs);
	const dark = worst(INK_DARK, bgs);
	if (Math.max(light, dark) >= CARD_MIN_CONTRAST) {
		return { ink: light >= dark ? INK_LIGHT : INK_DARK, plate: null };
	}
	const plate = bgs[0];
	const onPlate = worst(INK_LIGHT, [plate]) >= worst(INK_DARK, [plate]);
	return { ink: onPlate ? INK_LIGHT : INK_DARK, plate };
}

/** Color del canto (grosor) de la carta: el principal oscurecido, para que no se pierda en la cancha. */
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
