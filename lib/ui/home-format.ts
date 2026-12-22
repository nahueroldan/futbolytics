/**
 * Que muestra el inicio de una competencia segun su FORMATO (puro, sin DB ni UI).
 *
 * El inicio no se arma por competencia sino por formato: sumar otra liga con
 * Apertura/Clausura y playoffs (o una copa de grupos y eliminatorias) es una
 * entrada del catalogo, no una pagina nueva. Cada formato declara el orden de
 * sus secciones y que banners admite; `components/competition-home.tsx` elige el
 * componente de formato (`LeagueHome` / `CupHome`) con `homeFormatOf`.
 */

import type { Competition } from "@/lib/competitions";

/**
 * - `league-with-playoffs`: torneos con zonas, tabla anual y playoffs (la LPF).
 * - `cup-groups-knockout`: fase de grupos y eliminatorias (la Libertadores).
 * - `zones-knockout`: zonas y reducido (divisiones: Primera Nacional, etc.), sin
 *   campeon de torneo ni de copa: el ganador del reducido asciende.
 */
export type HomeFormat =
	| "league-with-playoffs"
	| "cup-groups-knockout"
	| "zones-knockout";

/** Bloques del inicio, en el orden en que se ven. */
export type HomeSectionId =
	| "banners"
	| "bracket"
	| "standings"
	| "upcoming"
	| "recent";

/** Banners que puede llevar el bloque `banners` (el del favorito va siempre). */
export interface HomeBannerKinds {
	/** Campeones de torneo (Apertura, Clausura): un banner por torneo terminado. */
	tournamentChampions: boolean;
	/** Campeon de Liga (art. 24.2) o, sin campeon, el lider de la tabla anual. */
	leagueHero: boolean;
	/** Lideres de cada zona. */
	zoneLeaders: boolean;
	/** Campeon de la copa (ganador de la final). */
	cupChampion: boolean;
}

export interface HomeProfile {
	format: HomeFormat;
	sections: readonly HomeSectionId[];
	banners: HomeBannerKinds;
	/** Las posiciones se muestran por `zones` (liga) o por `groups` (copa). */
	standings: "zones" | "groups";
}

export const HOME_PROFILES: Record<HomeFormat, HomeProfile> = {
	"league-with-playoffs": {
		format: "league-with-playoffs",
		sections: ["banners", "bracket", "standings", "upcoming", "recent"],
		banners: {
			tournamentChampions: true,
			leagueHero: true,
			zoneLeaders: true,
			cupChampion: false,
		},
		standings: "zones",
	},
	"cup-groups-knockout": {
		format: "cup-groups-knockout",
		sections: ["banners", "bracket", "standings", "upcoming", "recent"],
		banners: {
			tournamentChampions: false,
			leagueHero: false,
			zoneLeaders: false,
			cupChampion: true,
		},
		standings: "groups",
	},
	"zones-knockout": {
		format: "zones-knockout",
		sections: ["banners", "bracket", "standings", "upcoming", "recent"],
		banners: {
			tournamentChampions: false,
			leagueHero: false,
			zoneLeaders: false,
			cupChampion: false,
		},
		standings: "zones",
	},
};

/** Formato del inicio de una competencia (`Competition.format`: `league` | `cup` | `division`). */
export function homeFormatOf(c: Pick<Competition, "format">): HomeFormat {
	if (c.format === "cup") return "cup-groups-knockout";
	if (c.format === "division") return "zones-knockout";
	return "league-with-playoffs";
}

export function homeProfileOf(c: Pick<Competition, "format">): HomeProfile {
	return HOME_PROFILES[homeFormatOf(c)];
}

/**
 * Bloques que se renderizan: los del perfil, en su orden, salvo los que no
 * tienen datos (`has[id] === false`). Los banners, los proximos y los ultimos
 * van siempre (cada uno muestra su propio estado vacio; los banners guardan el
 * lugar de la carta del favorito); las llaves y las posiciones solo con datos.
 */
export function homeSectionsToShow(
	profile: HomeProfile,
	has: Partial<Record<HomeSectionId, boolean>>,
): HomeSectionId[] {
	return profile.sections.filter((id) => {
		if (id === "bracket" || id === "standings") return has[id] === true;
		return has[id] !== false;
	});
}
