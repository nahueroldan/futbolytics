import type { SourceName } from "../sources/types";

/** Que secciones del reglamento (`season_rules.rules`) son obligatorias en la competencia. */
export interface RulesRequirements {
	relegation: boolean;
	playoffs: boolean;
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
