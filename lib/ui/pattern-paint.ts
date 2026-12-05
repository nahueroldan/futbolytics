import { luminance, parseHex } from "@/lib/contrast";
import type { KitPattern } from "@/lib/teams";
import { NEUTRAL_COLOR, normalizeColors } from "@/lib/ui/match-card";

/** Cantidad de rayas de la camiseta "vertical" (impar: los bordes llevan el color principal). */
export const VERTICAL_STRIPES = 7;

const round = (n: number) => Math.round(n * 100) / 100;

/** Placa oscura de la carta. */
export const PLATE_COLOR = "#1a1a1a";
/** Luminancia minima para que un color se distinga sobre la placa. */
const MIN_ACCENT_LUMINANCE = 0.08;

/**
 * Color de acento (separadores, filete) sobre la placa oscura: el primer color
 * del club con luminancia suficiente; si todos son oscuros, blanco.
 */
export function accentOnPlate(
	colors: readonly string[] | null | undefined,
): string {
	const list = normalizeColors(colors);
	return (
		list.find((c) => luminance(parseHex(c)) >= MIN_ACCENT_LUMINANCE) ??
		"#ffffff"
	);
}

/**
 * Fondo CSS PLANO (gradientes con cortes duros, sin degradados suaves) que
 * imita las bandas de la camiseta del club. `colors[0]` es el color principal
 * y `colors[1]` el secundario (si falta, se repite el principal).
 *
 * - solid: un solo color.
 * - vertical: rayas verticales alternadas (principal / secundario).
 * - horizontal: franja central del secundario entre dos del principal.
 * - sash: banda diagonal "/" del secundario sobre el fondo del principal
 *   (de abajo a la izquierda hacia arriba a la derecha, como la banda roja de
 *   River sobre blanco). `to bottom right` deja las lineas de corte
 *   perpendiculares a la diagonal principal: la banda corre de esquina a esquina.
 * - halves: mitades verticales (principal a la izquierda, secundario a la derecha).
 */
export function patternPaint(
	colors: readonly string[] | null | undefined,
	pattern: KitPattern | null | undefined,
): string {
	const list = normalizeColors(colors);
	const a = list[0] ?? NEUTRAL_COLOR;
	const b = list[1] ?? a;
	switch (pattern) {
		case "vertical": {
			const stops = Array.from({ length: VERTICAL_STRIPES }, (_, i) => {
				const from = round((i * 100) / VERTICAL_STRIPES);
				const to = round(((i + 1) * 100) / VERTICAL_STRIPES);
				return `${i % 2 === 0 ? a : b} ${from}% ${to}%`;
			});
			return `linear-gradient(90deg, ${stops.join(", ")})`;
		}
		case "horizontal":
			return `linear-gradient(180deg, ${a} 0 30%, ${b} 30% 70%, ${a} 70% 100%)`;
		case "sash":
			return `linear-gradient(to bottom right, ${a} 0 34%, ${b} 34% 66%, ${a} 66% 100%)`;
		case "halves":
			return `linear-gradient(90deg, ${a} 0 50%, ${b} 50% 100%)`;
		default:
			return `linear-gradient(${a}, ${a})`;
	}
}

/**
 * Barra vertical en miniatura (filas de tablas y cruces de llaves): el color
 * principal arriba y el secundario abajo con corte duro. Con un solo color, lisa.
 */
export function barPaint(colors: readonly string[] | null | undefined): string {
	const list = normalizeColors(colors);
	const a = list[0] ?? NEUTRAL_COLOR;
	const b = list[1] ?? a;
	return a === b
		? `linear-gradient(${a}, ${a})`
		: `linear-gradient(180deg, ${a} 0 50%, ${b} 50% 100%)`;
}
