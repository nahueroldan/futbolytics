import { createHash } from "node:crypto";
import { unstable_cache } from "next/cache";
import {
	COMPETITIONS,
	type Competition,
	competitionKey,
	getCompetitionByKey,
} from "@/lib/competitions";
import { compTag, TEAMS_TAG } from "@/lib/revalidate-tags";

/**
 * Cache de datos (`unstable_cache`) de las lecturas de `lib/data`. Respaldo de
 * 24 h: la invalidacion real la hace el pipeline via `/api/revalidate` con
 * tags (`comp:<clave>`, `teams`).
 */
export const DATA_REVALIDATE_SECONDS = 86_400;

/** Argumentos admitidos: solo primitivos (la clave se arma con ellos). */
export type CacheArg = string | number | boolean | null | undefined;

/** Clave de cache: nombre + argumentos serializados (JSON distingue "1" de 1 y undefined). */
export function cacheKeyParts(
	name: string,
	args: readonly CacheArg[],
): string[] {
	return ["data", name, ...args.map((a) => JSON.stringify(a) ?? "undefined")];
}

/** Hash corto y estable de una lista de ids (claves de cache cortas). */
export function hashIds(ids: readonly string[]): string {
	return createHash("sha1")
		.update([...ids].sort().join(","))
		.digest("hex")
		.slice(0, 16);
}

/**
 * El cache se saltea (se lee directo de la base) durante el build sin base
 * real (`query` tolera errores y devolveria vacio: no debe quedar cacheado) y
 * con `DATA_CACHE_DISABLED=1` (depuracion).
 */
export function cacheBypassed(): boolean {
	if (process.env.DATA_CACHE_DISABLED === "1") return true;
	return (
		process.env.NEXT_PHASE === "phase-production-build" &&
		process.env.VERCEL !== "1"
	);
}

/**
 * Lee `fn` a traves de `unstable_cache` con esa clave y esos tags. Si `fn`
 * lanza (base caida, `lib/data/query.ts`) el error se propaga y NO se cachea.
 * El valor se serializa en JSON: solo tipos planos (sin Map/Set/Date).
 */
export function readCached<R>(
	name: string,
	args: readonly CacheArg[],
	tags: string[],
	fn: () => Promise<R>,
): Promise<R> {
	if (cacheBypassed()) return fn();
	return unstable_cache(fn, cacheKeyParts(name, args), {
		tags,
		revalidate: DATA_REVALIDATE_SECONDS,
	})();
}

/**
 * Lectura de una competencia: tag `comp:<compKey>`. Una clave fuera del
 * catalogo no se cachea (evita entradas y tags arbitrarios).
 */
export function readCachedByComp<R>(
	name: string,
	compKey: string,
	args: readonly CacheArg[],
	fn: () => Promise<R>,
): Promise<R> {
	if (!getCompetitionByKey(compKey)) return fn();
	return readCached(name, [compKey, ...args], [compTag(compKey)], fn);
}

/**
 * Lectura transversal (equipos, H2H, temporadas vigentes de todas las
 * competencias publicadas): tag `teams` mas `comp:<clave>` de cada competencia
 * `live`. Solo se cachea con el catalogo real (`COMPETITIONS`); un catalogo
 * inyectado (tests) se lee directo.
 */
export function readCachedGlobal<R>(
	name: string,
	catalog: readonly Competition[],
	args: readonly CacheArg[],
	fn: () => Promise<R>,
): Promise<R> {
	if (catalog !== COMPETITIONS) return fn();
	const live = catalog.filter((c) => c.status === "live");
	const tags = [TEAMS_TAG, ...live.map((c) => compTag(competitionKey(c)))];
	return readCached(name, args, tags, fn);
}
