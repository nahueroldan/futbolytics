/**
 * Tags del cache de datos (`unstable_cache`) y su contrato con `/api/revalidate`.
 * Puro: lo usan la capa de datos, la API y el pipeline (que arma el body).
 */

/** Tag global de las lecturas de equipos (`getTeams`, `getTeamMatches`, H2H). */
export const TEAMS_TAG = "teams";

/** Tope de tags por llamada al endpoint. */
export const MAX_REVALIDATE_TAGS = 50;

/** Whitelist: `comp:<scope>/<slug>` (p. ej. `comp:ar/liga-profesional`) o `teams`. */
const COMP_TAG = /^comp:[a-z]{2,12}\/[a-z0-9-]+$/;

/** Tag de una competencia a partir de su clave de catalogo (`ar/liga-profesional`). */
export function compTag(compKey: string): string {
	return `comp:${compKey}`;
}

export function isValidRevalidateTag(tag: unknown): tag is string {
	return typeof tag === "string" && (tag === TEAMS_TAG || COMP_TAG.test(tag));
}

export type ParsedRevalidateBody =
	| { kind: "global" }
	| { kind: "tags"; tags: string[]; ignored: number }
	| { kind: "invalid" };

/**
 * Interpreta el body ya parseado de `/api/revalidate`. Sin body (o sin campo
 * `tags`) es la invalidacion global de siempre (compatibilidad hacia atras).
 * Con `tags`, se filtran por whitelist y se deduplican; si no queda ninguno
 * valido (o hay demasiados) el pedido es invalido: no se invalida nada.
 */
export function parseRevalidateBody(body: unknown): ParsedRevalidateBody {
	if (body === undefined || body === null) return { kind: "global" };
	if (typeof body !== "object" || Array.isArray(body))
		return { kind: "invalid" };
	const raw = (body as { tags?: unknown }).tags;
	if (raw === undefined) return { kind: "global" };
	if (!Array.isArray(raw) || raw.length > MAX_REVALIDATE_TAGS)
		return { kind: "invalid" };
	const tags = [...new Set(raw.filter(isValidRevalidateTag))];
	if (tags.length === 0) return { kind: "invalid" };
	return { kind: "tags", tags, ignored: raw.length - tags.length };
}

/**
 * Body que manda el pipeline: `comp:<clave>` de cada competencia con cambios
 * (sin repetir) y `teams` si cambiaron los equipos. Sin cambios, null.
 */
export function buildRevalidateBody(input: {
	competitions: readonly string[];
	teamsChanged?: boolean;
}): { tags: string[] } | null {
	const tags = [...new Set(input.competitions.map(compTag))];
	if (tags.length === 0) return null;
	if (input.teamsChanged) tags.push(TEAMS_TAG);
	return { tags };
}
