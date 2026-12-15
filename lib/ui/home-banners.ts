import type { Bracket } from "@/lib/analytics/bracket";
import {
	leagueChampion,
	type Margin,
	marginOverSecond,
	type TournamentChampion,
	tournamentChampion,
	type ZonePhaseProgress,
} from "@/lib/analytics/champion";
import type { Match, StandingRow, TeamRef } from "@/lib/data/types";
import type { Tournament } from "@/lib/tournaments";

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
		// El campeon de Liga no lleva cifras: la ventaja es solo del lider anual.
		margin: champion ? null : marginOverSecond(annual, row.team.slug),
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

/** Campeon de un torneo ya terminado (final de playoffs decidida). */
export interface TournamentBanner {
	tournament: Tournament;
	champion: TournamentChampion;
}

/**
 * Banners de campeon de torneo, en el orden recibido (el de `TOURNAMENTS`:
 * Apertura y despues Clausura). Un torneo sin final decidida (en curso, sin
 * playoffs cargados, empate sin definir) no tiene banner.
 */
export function tournamentBanners(
	brackets: readonly { tournament: Tournament; bracket: Bracket<Match> }[],
): TournamentBanner[] {
	return brackets.flatMap(({ tournament, bracket }) => {
		const champion = tournamentChampion(bracket);
		return champion ? [{ tournament, champion }] : [];
	});
}

/**
 * Banner del campeon de una copa (el ganador de la final): uno solo, igual al de
 * los campeones de torneo de la liga (`kind: "champion"`, sin cifras). Sin final
 * decidida (`tournamentChampion` devuelve null) no hay banner.
 */
export function cupBannerRefs(
	champion: TournamentChampion | null,
): BannerRef[] {
	return champion
		? [{ key: "copa", kind: "champion", slug: champion.team.slug }]
		: [];
}

/** Un banner del inicio que muestra a un equipo (para decidir si se repite con el favorito). */
export interface BannerRef {
	/** `torneo-<torneo>`, `liga` (campeon de Liga), `hero` (lider anual) o `zone-<zona>`: va en `data-banner` del `<li>`. */
	key: string;
	kind: "champion" | "hero" | "leader";
	/** Slug del equipo: va en `data-team` del `<li>`. */
	slug: string;
}

/**
 * Los banners del inicio, en el orden en que se ven: campeones de torneo
 * (Apertura, Clausura), el campeon de Liga o, sin campeon, el lider anual
 * (`hero`) y los lideres de zona. Los tres campeones son banners iguales
 * (`kind: "champion"`); solo el lider anual es el banner grande.
 */
export function bannerRefs(
	hero: HeroBanner | null,
	leaders: readonly ZoneLeader[],
	tournaments: readonly TournamentBanner[] = [],
): BannerRef[] {
	return [
		...tournaments.map((b) => ({
			key: `torneo-${b.tournament}`,
			kind: "champion" as const,
			slug: b.champion.team.slug,
		})),
		...(hero
			? [
					hero.kind === "champion"
						? { key: "liga", kind: "champion" as const, slug: hero.team.slug }
						: { key: "hero", kind: "hero" as const, slug: hero.team.slug },
				]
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
 * Columnas de escritorio (>=1024px, sin favorito) en el orden de los banners:
 * solo el lider anual (`hero`) es un poco mas ancho (1,2fr); los campeones y los
 * lideres de zona son 1fr, asi que los tres campeones miden lo mismo. Hay al
 * menos tres columnas (un banner solo no se estira a todo el ancho) y como mucho
 * cuatro (de ahi wrapea). Sin campeones da `1.2fr 1fr 1fr`, la grilla de siempre.
 */
export function bannerColumns(refs: readonly BannerRef[]): string {
	const cols = refs
		.slice(0, 4)
		.map((r) => (r.kind === "hero" ? "1.2fr" : "1fr"));
	while (cols.length < 3) cols.push("1fr");
	return cols.join(" ");
}

/**
 * En movil (<640px) la grilla es de 2 columnas: el principal (lider anual)
 * ocupa las dos y los demas van de a dos. Una tira de banners sin principal
 * (campeones, lideres) con cantidad impar deja un hueco: el ultimo lo ocupa.
 * Un lider de zona se estira a las dos columnas; un campeon NO (los tres
 * campeones son iguales): queda centrado, del mismo ancho y alto que los demas.
 * Devuelve el ultimo de cada tira impar; con `onlyWithChampion` solo las tiras
 * que traen un campeon (sin favorito, las dos zonas ya eran par).
 */
function oddRunEnds(
	refs: readonly BannerRef[],
	onlyWithChampion: boolean,
): BannerRef[] {
	const ends: BannerRef[] = [];
	let run: BannerRef[] = [];
	const close = () => {
		const last = run[run.length - 1];
		if (
			last &&
			run.length % 2 === 1 &&
			(!onlyWithChampion || run.some((r) => r.kind === "champion"))
		)
			ends.push(last);
		run = [];
	};
	for (const r of refs) {
		if (r.kind === "hero") close();
		else run.push(r);
	}
	close();
	return ends;
}

/**
 * CSS del inicio (una `<style>` en la pagina, que es estatica) para no repetir
 * al favorito en los banners de los demas. El favorito vive en el navegador
 * (`data-fav-team` en <html>, lo deja el script del <head> antes de pintar y lo
 * mantiene `FavoriteBanner`), asi que el servidor deja una regla por cada equipo
 * que figura en algun banner (campeon de torneo, de liga o lider de zona): oculta
 * sus banners y fija `--bnr-rest` (cuantos quedan en la columna derecha,
 * escritorio). En movil, si queda una tira impar de banners chicos, el ultimo
 * ocupa su fila para no dejar un hueco (los campeones, centrados y del mismo
 * ancho; ver `oddRunEnds`) y, con favorito, se anula esa regla en los banners
 * que dejaron de ser el ultimo de una tira impar. Sin favorito, o con uno que no
 * figura en los banners, no rige ninguna regla de ocultar.
 */
export function favoriteBannerCss(
	refs: readonly BannerRef[],
	options: { cols?: string } = {},
): string {
	const safe = refs.filter((r) => SAFE.test(r.key) && SAFE.test(r.slug));
	const total = Math.max(1, safe.length);
	// Un campeon suelto no se estira: centrado a ancho de una columna (el mismo de los otros dos).
	const span = (scope: string, r: BannerRef) =>
		`@media (max-width:639px){${scope}.bnr>li[data-banner="${r.key}"]{grid-column:1/-1;${
			r.kind === "champion"
				? "justify-self:center;width:calc(50% - 0.375rem);"
				: ""
		}}}`;
	// Sin favorito, el ultimo de una tira impar ocupa su fila; con favorito la tira cambia
	// y esa regla base se anula (si no, un banner par quedaria suelto en su propia fila).
	const baseEnds = oddRunEnds(safe, true);
	const reset = (scope: string, r: BannerRef) =>
		`@media (max-width:639px){${scope}.bnr>li[data-banner="${r.key}"]{grid-column:auto;justify-self:auto;width:auto;}}`;
	const rules = [
		`.bnr{--bnr-rest:${total};--bnr-k:${bannerScale(total)};}`,
		...(safe.length
			? [`.bnr{--bnr-cols:${options.cols ?? bannerColumns(safe)};}`]
			: []),
		...baseEnds.map((r) => span("", r)),
	];
	for (const slug of new Set(safe.map((r) => r.slug))) {
		const rest = visibleBanners(safe, slug);
		const fav = `html[data-fav-team="${slug}"]`;
		const ends = oddRunEnds(rest, false);
		rules.push(
			`${fav} .bnr>li[data-team="${slug}"]:not(.bnr-fav){display:none;}`,
			`${fav} .bnr{--bnr-rest:${Math.max(1, rest.length)};--bnr-k:${bannerScale(rest.length)};}`,
			...baseEnds
				.filter(
					(b) =>
						rest.some((r) => r.key === b.key) &&
						!ends.some((e) => e.key === b.key),
				)
				.map((b) => reset(`${fav} `, b)),
			...ends.map((r) => span(`${fav} `, r)),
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

/**
 * Script (texto) que quita `data-fav` de <html> cuando el favorito no esta entre
 * `slugs` (los equipos con fila en las tablas del inicio mostrado). Los slugs
 * se filtran con la misma regla que `favoriteBannerCss` (solo `[A-Za-z0-9_-]`):
 * lo que no la cumple no entra al script.
 */
export function favoriteGateScript(slugs: readonly string[]): string {
	const safe = slugs.filter((s) => SAFE.test(s));
	return `try{var e=document.documentElement,t=e.getAttribute("data-fav-team");if(t&&!${JSON.stringify(
		Object.fromEntries(safe.map((s) => [s, 1])),
	)}.hasOwnProperty(t))e.removeAttribute("data-fav")}catch(x){}`;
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
