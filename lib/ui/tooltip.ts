/** Geometria pura del tooltip: lo mantiene dentro del viewport. */

export type TooltipSide = "top" | "bottom";

/**
 * Desplazamiento horizontal (px) para que un tooltip centrado en `centerX`
 * no se salga de `[margin, viewportWidth - margin]`. Si no entra en ningun
 * caso (tooltip mas ancho que el viewport), lo alinea al borde izquierdo.
 */
export function tooltipShift(
	centerX: number,
	tipWidth: number,
	viewportWidth: number,
	margin = 8,
): number {
	const left = centerX - tipWidth / 2;
	const right = centerX + tipWidth / 2;
	if (tipWidth > viewportWidth - margin * 2) return margin - left;
	if (left < margin) return margin - left;
	if (right > viewportWidth - margin) return viewportWidth - margin - right;
	return 0;
}

/** Lado del tooltip: el preferido si entra; si no, el opuesto; si ninguno, el que tiene mas lugar. */
export function pickSide(
	triggerTop: number,
	triggerBottom: number,
	tipHeight: number,
	viewportHeight: number,
	preferred: TooltipSide = "top",
	margin = 8,
): TooltipSide {
	const above = triggerTop - margin >= tipHeight;
	const below = viewportHeight - triggerBottom - margin >= tipHeight;
	if (preferred === "top" ? above : below) return preferred;
	if (preferred === "top" ? below : above) {
		return preferred === "top" ? "bottom" : "top";
	}
	return triggerTop > viewportHeight - triggerBottom ? "top" : "bottom";
}
