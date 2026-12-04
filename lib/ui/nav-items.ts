/** Destinos de la navegacion principal (logica pura, testeable sin DOM). */

export type NavKey =
	| "home"
	| "tables"
	| "fixture"
	| "bracket"
	| "stats"
	| "teams"
	| "averages";

export interface NavItem {
	href: string;
	key: NavKey;
}

/** Orden del menu superior de escritorio (todos los destinos). */
export const NAV_ITEMS: readonly NavItem[] = [
	{ href: "/", key: "home" },
	{ href: "/tablas", key: "tables" },
	{ href: "/fixture", key: "fixture" },
	{ href: "/llaves", key: "bracket" },
	{ href: "/estadisticas", key: "stats" },
	{ href: "/equipos", key: "teams" },
	{ href: "/promedios", key: "averages" },
];

/** Items fijos de la barra inferior movil (8 con Ajustes no entran en 360 px). */
export const BAR_ITEMS: readonly NavItem[] = NAV_ITEMS.filter((i) =>
	["home", "tables", "fixture", "bracket", "teams"].includes(i.key),
);

/** Destinos que van dentro de "Mas" (junto con Ajustes). */
export const MORE_ITEMS: readonly NavItem[] = NAV_ITEMS.filter(
	(i) => !BAR_ITEMS.includes(i),
);

/** Ruta activa: el inicio solo coincide exacto; el resto, por prefijo de segmento. */
export function isActivePath(pathname: string, href: string): boolean {
	if (href === "/") return pathname === "/";
	return pathname === href || pathname.startsWith(`${href}/`);
}
