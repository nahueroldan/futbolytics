import {
	leagueChampion,
	type Margin,
	marginOverSecond,
	type ZonePhaseProgress,
} from "@/lib/analytics/champion";
import type { StandingRow, TeamRef } from "@/lib/data/types";

/** Banner protagonista del inicio: el campeon de liga o, sin campeon, el lider anual. */
export interface HeroBanner {
	kind: "champion" | "annual";
	team: TeamRef;
	points: number;
	played: number;
	margin: Margin | null;
}

/** Lider de una zona (la fila en la posicion 1). */
export interface ZoneLeader {
	zone: string;
	team: TeamRef;
	points: number;
	played: number;
}

/**
 * Banner principal: con campeon de liga (art. 24.2, `leagueChampion`) es el
 * campeon; si no, el lider de la tabla anual. Sin filas anuales, null.
 */
export function heroBanner(
	phases: readonly ZonePhaseProgress[],
	annual: readonly StandingRow[],
): HeroBanner | null {
	const champion = leagueChampion(phases, annual);
	const row = champion
		? annual.find((r) => r.team.slug === champion.slug)
		: annual[0];
	if (!row) return null;
	return {
		kind: champion ? "champion" : "annual",
		team: row.team,
		points: row.points,
		played: row.played,
		margin: marginOverSecond(annual, row.team.slug),
	};
}

/** Lideres de zona en el orden de `zones`; una zona sin fila en la posicion 1 se omite. */
export function zoneLeaders(
	standings: readonly StandingRow[],
	zones: readonly string[],
): ZoneLeader[] {
	return zones.flatMap((zone) => {
		const lead = standings.find((r) => r.group === zone && r.position === 1);
		return lead
			? [{ zone, team: lead.team, points: lead.points, played: lead.played }]
			: [];
	});
}

/**
 * Lideres de zona que se muestran junto al banner principal. Con campeon de
 * liga (la liga termino) el inicio muestra solo al campeon: los lideres de las
 * zonas de Apertura y Clausura ya no aportan y se omiten. Mientras no haya
 * campeon (fase en curso o empate sin resolver) se muestran todos.
 */
export function visibleLeaders(
	hero: HeroBanner | null,
	leaders: readonly ZoneLeader[],
): ZoneLeader[] {
	return hero?.kind === "champion" ? [] : [...leaders];
}

/** Un banner del inicio que muestra a un equipo (para decidir si se repite con el favorito). */
export interface BannerRef {
	/** `hero` (campeon o lider anual) o `zone-<zona>`: va en `data-banner` del `<li>`. */
	key: string;
	kind: "hero" | "leader";
	/** Slug del equipo: va en `data-team` del `<li>`. */
	slug: string;
}

/** Los banners "de siempre" del inicio, en orden: el principal y los lideres de zona. */
export function bannerRefs(
	hero: HeroBanner | null,
	leaders: readonly ZoneLeader[],
): BannerRef[] {
	return [
		...(hero
			? [{ key: "hero", kind: "hero" as const, slug: hero.team.slug }]
			: []),
		...leaders.map((l) => ({
			key: `zone-${l.zone}`,
			kind: "leader" as const,
			slug: l.team.slug,
		})),
	];
}

/**
 * Banners que quedan en la columna de "otros equipos" cuando `favorite` es el
 * equipo favorito: se saca todo banner que ya muestra al favorito (es campeon o
 * lider, anual o de zona), porque su carta grande ya esta arriba. Sin favorito,
 * todos. Es la misma regla que aplica `favoriteBannerCss` con CSS.
 */
export function visibleBanners(
	refs: readonly BannerRef[],
	favorite: string | null,
): BannerRef[] {
	return favorite ? refs.filter((r) => r.slug !== favorite) : [...refs];
}

const SAFE = /^[A-Za-z0-9_-]+$/;

/**
 * Escala de la version chica (escritorio) de los banners segun cuantos quedan
 * apilados junto a la carta del favorito: con menos, cada uno es mas alto y su
 * contenido crece para no quedar vacio (1 -> 2,1x; 2 -> 1,45x; 3 -> 1x; 4 o mas, algo menor).
 */
export function bannerScale(count: number): number {
	if (count >= 4) return 0.85;
	if (count === 3) return 1;
	if (count === 2) return 1.45;
	return 2.1;
}

/**
 * CSS del inicio (una `<style>` en la pagina, que es estatica) para no repetir
 * al favorito en los banners de los demas. El favorito vive en el navegador
 * (`data-fav-team` en <html>, lo deja el script del <head> antes de pintar y lo
 * mantiene `FavoriteBanner`), asi que el servidor deja una regla por cada equipo
 * que figura en algun banner: oculta sus banners y fija `--bnr-rest` (cuantos
 * quedan en la columna derecha, escritorio). En movil, si queda un lider suelto
 * (cantidad impar) ocupa las dos columnas para no dejar un hueco. Sin favorito,
 * o con uno que no figura en los banners, no rige ninguna regla de ocultar.
 */
export function favoriteBannerCss(refs: readonly BannerRef[]): string {
	const safe = refs.filter((r) => SAFE.test(r.key) && SAFE.test(r.slug));
	const total = Math.max(1, safe.length);
	const rules = [`.bnr{--bnr-rest:${total};--bnr-k:${bannerScale(total)};}`];
	for (const slug of new Set(safe.map((r) => r.slug))) {
		const rest = visibleBanners(safe, slug);
		const fav = `html[data-fav-team="${slug}"]`;
		rules.push(
			`${fav} .bnr>li[data-team="${slug}"]:not(.bnr-fav){display:none;}`,
			`${fav} .bnr{--bnr-rest:${Math.max(1, rest.length)};--bnr-k:${bannerScale(rest.length)};}`,
		);
		const leaders = rest.filter((r) => r.kind === "leader");
		const last = leaders[leaders.length - 1];
		if (last && leaders.length % 2 === 1)
			rules.push(
				`@media (max-width:639px){${fav} .bnr>li[data-banner="${last.key}"]{grid-column:1/-1;}}`,
			);
	}
	return rules.join("");
}

/** Ancho relativo de una letra mayuscula de Archivo expandido muy pesado (en em). */
const NAME_EM_PER_CHAR = 0.8;

/**
 * Tamano (en cqw del banner) del nombre del club en Archivo expandido pesado.
 * El nombre puede partirse en dos renglones: se mide la linea mas larga
 * (la palabra mas larga o la mitad del texto). Sin pasarse de `max`.
 */
export function bannerNameSize(name: string, max: number, budget = 86): number {
	const text = name.trim();
	if (text.length === 0) return max;
	const longestWord = Math.max(...text.split(/\s+/).map((w) => w.length));
	const line =
		text.length > 11 ? Math.max(longestWord, text.length / 2) : text.length;
	const size = budget / (line * NAME_EM_PER_CHAR);
	return Math.round(Math.min(max, size) * 100) / 100;
}

/**
 * Tamano (en cqw) del nombre en el frente de la carta movil: una o dos lineas
 * como maximo. El banner principal es ancho (todo el ancho de la pantalla) y
 * el de zona va en media columna, por eso el tope cambia.
 */
export function bannerNameSizeMobile(name: string, hero: boolean): number {
	return bannerNameSize(name, hero ? 6.2 : 9, hero ? 86 : 70);
}

/** Datos de la carta "Mi equipo" del inicio (un equipo, serializable al cliente). */
export interface FavoriteStats {
	team: TeamRef;
	/** Zona del torneo en curso y posicion en ella; null si no esta en una zona. */
	zone: { name: string; position: number } | null;
	/** Posicion en la tabla anual; null si no figura. */
	annualPosition: number | null;
	points: number;
	played: number;
	won: number;
	drawn: number;
	lost: number;
	goalsFor: number;
	goalsAgainst: number;
}

/**
 * Datos de la carta del favorito para cada equipo con fila (el favorito vive en
 * el navegador, asi que la pagina, estatica, lleva el mapa de todos). Puntos y
 * partidos salen de la fila de zona (el torneo en curso) y, sin ella, de la
 * anual. Equipo sin ninguna fila: no figura.
 */
export function favoriteStats(
	zones: readonly StandingRow[],
	annual: readonly StandingRow[],
): Record<string, FavoriteStats> {
	const out: Record<string, FavoriteStats> = {};
	for (const row of [...annual, ...zones]) {
		const zoneRow = zones.find((r) => r.team.slug === row.team.slug);
		const annualRow = annual.find((r) => r.team.slug === row.team.slug);
		const src = zoneRow ?? annualRow;
		if (!src || out[row.team.slug]) continue;
		out[row.team.slug] = {
			team: src.team,
			zone:
				zoneRow?.group != null
					? { name: zoneRow.group, position: zoneRow.position }
					: null,
			annualPosition: annualRow?.position ?? null,
			points: src.points,
			played: src.played,
			won: src.won,
			drawn: src.drawn,
			lost: src.lost,
			goalsFor: src.goalsFor,
			goalsAgainst: src.goalsAgainst,
		};
	}
	return out;
}
