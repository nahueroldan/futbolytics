import {
	COMPETITIONS,
	type Competition,
	competitionKey,
	DEFAULT_COMPETITION_KEY,
} from "@/lib/competitions";

export interface CompetitionGroup<T> {
	key: string;
	/** Entrada del catalogo, o null si la clave no esta en el. */
	competition: Competition | null;
	items: T[];
}

/**
 * Agrupa elementos (partidos) por competencia. Orden: el del catalogo, y al
 * final las claves desconocidas por aparicion; los grupos vacios no existen.
 * Dentro de cada grupo se conserva el orden de entrada. Sin `competitionKey`
 * se asume la competencia por defecto.
 */
export function groupByCompetition<T extends { competitionKey?: string }>(
	items: readonly T[],
	catalog: readonly Competition[] = COMPETITIONS,
): CompetitionGroup<T>[] {
	const byKey = new Map<string, T[]>();
	for (const item of items) {
		const key = item.competitionKey ?? DEFAULT_COMPETITION_KEY;
		byKey.set(key, [...(byKey.get(key) ?? []), item]);
	}
	const known = catalog.map((c) => competitionKey(c));
	const keys = [
		...known.filter((k) => byKey.has(k)),
		...[...byKey.keys()].filter((k) => !known.includes(k)),
	];
	return keys.map((key) => ({
		key,
		competition: catalog.find((c) => competitionKey(c) === key) ?? null,
		items: byKey.get(key) ?? [],
	}));
}

/** Nombre de la competencia en el idioma pedido (la clave si no esta en el catalogo). */
export function competitionLabel(
	key: string | undefined,
	locale: "es" | "en",
	catalog: readonly Competition[] = COMPETITIONS,
): string {
	const k = key ?? DEFAULT_COMPETITION_KEY;
	const c = catalog.find((x) => competitionKey(x) === k);
	return c ? c.name[locale] : k;
}
