import type { SourceName } from "../sources/types";

/** Que secciones del reglamento (`season_rules.rules`) son obligatorias en la competencia. */
export interface RulesRequirements {
	relegation: boolean;
	playoffs: boolean;
}

/**
 * Invariantes de una fase de eliminatorias (ver `checkKnockoutInvariants`): una
 * ronda es un `stage` de ESPN (`EspnPhaseMapping.stage`) y un cruce es un par de
 * equipos con su `tieKey`.
 */
export interface KnockoutPhaseParams {
	/** Slug de fase interna. */
	phase: string;
	/** 2 = ida y vuelta (cada cruce con `leg` 1 y 2 y `tieKey`); 1 = partido unico (sin `leg`). */
	legs: 1 | 2;
	/**
	 * Cruces esperados por ronda (indice 0 = ronda 1). `null` = sin tope fijo (varia
	 * por edicion, p. ej. las rondas previas de la Libertadores). Un valor mayor al
	 * tope es un error; menos cruces es una ronda todavia incompleta.
	 */
	ties: ReadonlyArray<number | null>;
}

/** Parametros de los invariantes de un snapshot (ver `invariants.ts`). */
export interface InvariantParams {
	/** Equipos distintos que debe tener cada fase de zonas presente. */
	teams: number;
	/** Fechas de una fase de zonas completa (cada equipo juega esa cantidad de partidos). */
	zoneRounds: number;
	/** Zonas esperadas en las tablas de posiciones (de `teams / zones` equipos cada una). */
	zones: number;
	/** Slugs de fase con formato de zonas (los demas no se validan por fecha). */
	regularPhases: readonly string[];
	/** Fases de eliminatorias a validar (ida y vuelta, penales, partido unico). Opcional. */
	knockout?: readonly KnockoutPhaseParams[];
}

/** Fase interna y ronda (solo eliminatorias) que corresponden a un slug de season de ESPN. */
export interface EspnPhaseMapping {
	phase: string;
	/** Ronda de la eliminatoria (1 = primera); `null` en fases de zonas. */
	stage: number | null;
}

/**
 * Perfil de una competencia para el pipeline: todo lo que hoy es especifico de la
 * liga (slug de ESPN, fases, invariantes, fuentes) vive aca y no en constantes de
 * `espn.ts`, `invariants.ts` o `run.ts`.
 */
export interface CompetitionProfile {
	/** Clave del catalogo (`lib/competitions.ts`): "{scope}/{slug}". */
	key: string;
	/** `leagues.scope` y `leagues.slug` de la base. */
	scope: string;
	leagueSlug: string;
	/** Valor de `sync_log.source` para esta competencia (columna historica). */
	syncSource: string;
	/** El job programado solo recorre los perfiles habilitados. */
	enabled: boolean;
	/**
	 * Zona horaria con la que se MUESTRAN los horarios de la competencia (la base
	 * guarda UTC y el pipeline no la usa): la del publico, no la de cada sede.
	 * Opcional; el catalogo (`lib/competitions.ts`) sigue siendo la fuente de la UI
	 * y debe coincidir cuando la competencia se publique.
	 */
	displayTimeZone?: { id: string; label: { es: string; en: string } };
	/** Fuentes habilitadas para esta competencia. */
	sources: readonly SourceName[];
	espn: {
		/** Slug de liga en la API de ESPN (p. ej. "arg.1"). */
		leagueSlug: string;
		/** Slug de season de ESPN -> fase interna y ronda. */
		seasonSlugs: Readonly<Record<string, EspnPhaseMapping>>;
		/** "Season type" de ESPN con tabla de posiciones -> fase regular. */
		standingsTypes: ReadonlyArray<{ seasonType: number; phase: string }>;
	};
	invariants: InvariantParams;
	rules: RulesRequirements;
	/**
	 * Sync de plantel (ESPN `/teams/{id}/roster`, con `espn.leagueSlug`). Sin esta
	 * clave el perfil no sincroniza plantel. Limites de jugadores por equipo: fuera
	 * de ellos el roster se descarta (ver `roster-invariants.ts`).
	 */
	roster?: { minPlayers: number; maxPlayers: number };
	/**
	 * Sync de alineaciones y stats por partido (ESPN `summary?event=`). Sin esta clave
	 * el perfil no las sincroniza. `maxPerRun`: tope de partidos por corrida `full` o
	 * `--lineups-only` (el backfill inicial se completa en varias corridas);
	 * `resultsMaxPerRun` (por defecto 10): tope en `results`, donde solo hace falta
	 * absorber los partidos que terminaron durante el dia. `--lineups-limit=N` pisa ambos.
	 */
	lineups?: { maxPerRun: number; resultsMaxPerRun?: number };
	/**
	 * Backfill de totales historicos para los promedios (`backfill-totals.ts`), por
	 * temporada (anio): `standingsTypes` son los "season type" de ESPN que suman a la
	 * tabla de la temporada (se SUMAN: p. ej. Apertura + Clausura) y `scoreboardSlugs`
	 * los slugs de season de los eventos del scoreboard que juegan por esos puntos (con
	 * los que se contrasta la tabla). Sin esta clave el perfil no hace backfill de totales.
	 */
	relegationTotals?: Readonly<
		Record<
			number,
			{ standingsTypes: readonly number[]; scoreboardSlugs: readonly string[] }
		>
	>;
}
