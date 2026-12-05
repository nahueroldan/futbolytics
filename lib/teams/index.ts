import colorsJson from "./colors.json";

/** Patron de bandas de la camiseta (para las cartas de /equipos). */
export const KIT_PATTERNS = [
	"solid",
	"vertical",
	"horizontal",
	"sash",
	"halves",
] as const;
export type KitPattern = (typeof KIT_PATTERNS)[number];

export type TeamColors = {
	/** De 1 a 3 colores `#rrggbb`, ordenados por area en el escudo. */
	colors: string[];
	primary: string;
	secondary: string;
	/** Bandas de la camiseta: rayas verticales, franja horizontal, banda diagonal, mitades o lisa. */
	pattern: KitPattern;
};

const COLORS = colorsJson as unknown as Record<string, TeamColors>;

/** Gris neutro para equipos sin colores calculados (equipo nuevo, slug desconocido). */
export const FALLBACK_TEAM_COLORS: TeamColors = {
	colors: ["#6b7280", "#d1d5db"],
	primary: "#6b7280",
	secondary: "#d1d5db",
	pattern: "solid",
};

/** Slugs con colores calculados (los mismos que tienen escudo), en el orden de colors.json. */
export function teamColorSlugs(): string[] {
	return Object.keys(COLORS);
}

/** Colores del escudo del equipo; nunca lanza: slug desconocido devuelve un gris neutro. */
export function getTeamColors(slug: string | null | undefined): TeamColors {
	if (!slug) return FALLBACK_TEAM_COLORS;
	return Object.hasOwn(COLORS, slug) ? COLORS[slug] : FALLBACK_TEAM_COLORS;
}

/**
 * Ruta publica del escudo (`/crests/<slug>.webp`), o null si no tenemos el
 * archivo. colors.json se genera desde public/crests/, asi que sus claves son
 * exactamente los escudos disponibles.
 */
export function getCrestSrc(slug: string | null | undefined): string | null {
	if (!slug || !Object.hasOwn(COLORS, slug)) return null;
	return `/crests/${slug}.webp`;
}

/**
 * Ruta publica del escudo HD (`/crests/hd/<slug>.webp`, hasta 400 px), para
 * tarjetas grandes y tamanos >= 80 px. Null si no hay escudo.
 */
export function getCrestHdSrc(slug: string | null | undefined): string | null {
	return getCrestSrc(slug) ? `/crests/hd/${slug}.webp` : null;
}
