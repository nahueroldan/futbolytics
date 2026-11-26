/** Logica pura del menu flotante de ajustes (testeable sin DOM). */

/** Orden fijo de las secciones del menu. */
export const SECTION_ORDER = [
	"theme",
	"language",
	"country",
	"competition",
] as const;
export type SectionId = (typeof SECTION_ORDER)[number];

/** Secciones visibles: Pais y Competencia solo si hay algo que elegir o mostrar. */
export function visibleSections(counts: {
	countries: number;
	competitions: number;
}): SectionId[] {
	return SECTION_ORDER.filter((id) =>
		id === "country"
			? counts.countries > 0
			: id === "competition"
				? counts.competitions > 0
				: true,
	);
}

const TOP_ZONE = 96;
const MIN_DELTA = 8;

/**
 * Visibilidad del boton flotante: arriba de todo o con el menu abierto siempre
 * visible; baja el scroll -> se oculta; sube -> reaparece. Movimientos menores
 * a MIN_DELTA no cambian el estado (evita parpadeo).
 */
export function nextFabVisible({
	prevY,
	y,
	visible,
	pinned,
}: {
	prevY: number;
	y: number;
	visible: boolean;
	pinned: boolean;
}): boolean {
	if (pinned || y <= TOP_ZONE) return true;
	const delta = y - prevY;
	if (delta >= MIN_DELTA) return false;
	if (delta <= -MIN_DELTA) return true;
	return visible;
}

/** Indice del siguiente elemento al tabular dentro del dialogo (con vuelta). */
export function nextFocusIndex(
	count: number,
	current: number,
	backwards: boolean,
): number {
	if (count <= 0) return -1;
	if (current < 0) return backwards ? count - 1 : 0;
	return (current + (backwards ? -1 : 1) + count) % count;
}
