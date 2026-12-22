/** Logica pura del menu flotante de ajustes (testeable sin DOM). */

/** Evento de window con el que la barra inferior movil pide abrir Ajustes. */
export const OPEN_SETTINGS_EVENT = "futbolytics:open-settings";

/** Ancho minimo (px) desde el que existe la seccion Inicio (grillas de varias columnas). */
export const HOME_SECTION_MIN_WIDTH = 640;

/**
 * Orden fijo de las secciones: Pais y competencia primero (es el contexto de
 * todo lo demas), despues Inicio, Idioma, Tema y los colores del equipo favorito.
 */
export const SECTION_ORDER = [
	"place",
	"home",
	"language",
	"theme",
	"team",
] as const;
export type SectionId = (typeof SECTION_ORDER)[number];

/**
 * Secciones visibles: Pais y competencia siempre (aunque haya una sola opcion,
 * comunica el contexto); Inicio solo en el inicio (`home`), donde se ve el
 * efecto de lo que se elige; Mi equipo (toggle de los colores) solo con un
 * equipo favorito (`team`): sin favorito el toggle no tendria efecto.
 */
export function visibleSections(
	opts: { home?: boolean; team?: boolean } = {},
): SectionId[] {
	return SECTION_ORDER.filter(
		(id) =>
			(id !== "home" || opts.home === true) &&
			(id !== "team" || opts.team === true),
	);
}

type Grouped = { slug: string; group?: "leagues" | "cups" };

/** Orden de los grupos de competencias en Ajustes (sin grupo, al final y sin encabezado). */
const GROUP_ORDER = ["leagues", "cups"] as const;

/**
 * Agrupa las competencias de un pais por tipo (Ligas, Copas), conservando el
 * orden del catalogo dentro de cada grupo. Con un solo grupo no hay encabezado
 * (`heading: false`).
 */
export function groupCompetitions<T extends Grouped>(
	items: readonly T[],
): { group: "leagues" | "cups" | null; heading: boolean; items: T[] }[] {
	const buckets = [...GROUP_ORDER, null].map((g) => ({
		group: g,
		items: items.filter((c) => (c.group ?? null) === g),
	}));
	const filled = buckets.filter((b) => b.items.length > 0);
	return filled.map((b) => ({
		...b,
		heading: filled.length > 1 && b.group !== null,
	}));
}

/** Slugs en orden visual (grupo por grupo): el que recorren las flechas. */
export function visualOrder<T extends Grouped>(items: readonly T[]): string[] {
	return groupCompetitions(items).flatMap((g) => g.items.map((c) => c.slug));
}

/** Nota "Mas competencias proximamente": solo con un unico pais y una unica competencia. */
export function hasMoreSoon(countries: number, competitions: number): boolean {
	return countries <= 1 && competitions <= 1;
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

/**
 * Opcion de un radiogroup al pulsar una tecla (flechas con vuelta, Home, End);
 * -1 si la tecla no navega.
 */
export function nextRadioIndex(
	count: number,
	current: number,
	key: string,
): number {
	if (count <= 0) return -1;
	switch (key) {
		case "ArrowRight":
		case "ArrowDown":
			return (current + 1) % count;
		case "ArrowLeft":
		case "ArrowUp":
			return (current - 1 + count) % count;
		case "Home":
			return 0;
		case "End":
			return count - 1;
		default:
			return -1;
	}
}
