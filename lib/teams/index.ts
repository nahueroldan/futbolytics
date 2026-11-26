import colorsJson from "./colors.json";

export type TeamColors = {
	/** De 1 a 3 colores `#rrggbb`, ordenados por area en el escudo. */
	colors: string[];
	primary: string;
	secondary: string;
};

const COLORS = colorsJson as Record<string, TeamColors>;

/** Gris neutro para equipos sin colores calculados (equipo nuevo, slug desconocido). */
export const FALLBACK_TEAM_COLORS: TeamColors = {
	colors: ["#6b7280", "#d1d5db"],
	primary: "#6b7280",
	secondary: "#d1d5db",
};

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

/**
 * Textura ambiental del equipo (`/crests/ambient/<slug>.webp`): el escudo en
 * 96 px y muy desenfocado (npm run crests:ambient), para ampliarlo por CSS de
 * fondo sin pixelarse. Null si no hay escudo.
 */
export function getAmbientSrc(slug: string | null | undefined): string | null {
	return getCrestSrc(slug) ? `/crests/ambient/${slug}.webp` : null;
}
