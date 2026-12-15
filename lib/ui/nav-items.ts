/** Destinos de la navegacion principal (logica pura, testeable sin DOM). */

import {
	type Competition,
	type CompetitionSection,
	compHomeHref,
	compHref,
	stripCompetitionPrefix,
} from "@/lib/competitions";

export type NavKey =
	| "home"
	| "tables"
	| "fixture"
	| "bracket"
	| "teams"
	| "averages";

export interface NavItem {
	/** Ruta base sin idioma ni competencia ("/tablas"). Las `scoped` cuelgan de `/{scope}/{comp}`. */
	href: string;
	key: NavKey;
	/** true: la seccion es de una competencia y se enlaza con la competencia actual. */
	scoped: boolean;
	/** Seccion del catalogo (`Competition.sections`) de un destino `scoped`. */
	section?: CompetitionSection;
}

/** Orden del menu superior de escritorio (todos los destinos). */
export const NAV_ITEMS: readonly NavItem[] = [
	{ href: "/", key: "home", scoped: false },
	{ href: "/tablas", key: "tables", scoped: true, section: "tablas" },
	{ href: "/fixture", key: "fixture", scoped: true, section: "fixture" },
	{ href: "/llaves", key: "bracket", scoped: true, section: "llaves" },
	{ href: "/equipos", key: "teams", scoped: true, section: "equipos" },
	{ href: "/promedios", key: "averages", scoped: true, section: "promedios" },
];

/** Items fijos de la barra inferior movil (8 con Ajustes no entran en 360 px). */
export const BAR_ITEMS: readonly NavItem[] = NAV_ITEMS.filter((i) =>
	["home", "tables", "fixture", "bracket", "teams"].includes(i.key),
);

/** Destinos que van dentro de "Mas" (junto con Ajustes). */
export const MORE_ITEMS: readonly NavItem[] = NAV_ITEMS.filter(
	(i) => !BAR_ITEMS.includes(i),
);

/**
 * Enlace de un destino para la competencia indicada (sin idioma). "Inicio" va al
 * inicio de ESA competencia (`/` la LPF, `/{scope}/{comp}` las demas).
 */
export function navHref(item: NavItem, compKey: string): string {
	if (item.key === "home") return compHomeHref(compKey);
	return item.scoped && item.section
		? compHref(compKey, item.section)
		: item.href;
}

/** Destinos visibles: los `scoped` solo si la competencia habilita su seccion. */
export function visibleNavItems(
	items: readonly NavItem[],
	competition: Pick<Competition, "sections"> | null | undefined,
): NavItem[] {
	return items.filter(
		(i) =>
			!i.scoped ||
			(i.section !== undefined && !!competition?.sections.includes(i.section)),
	);
}

/**
 * Ruta activa: el inicio solo coincide exacto; el resto, por prefijo de
 * segmento. Ignora el prefijo `/{scope}/{comp}` de las rutas de competencia
 * (`/ar/liga-profesional/tablas/x` cuenta como `/tablas/x`).
 */
export function isActivePath(pathname: string, href: string): boolean {
	const path = stripCompetitionPrefix(pathname);
	if (href === "/") return path === "/";
	return path === href || path.startsWith(`${href}/`);
}
