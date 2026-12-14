import {
	type ZonePhaseProgress,
	zonePhasesComplete,
} from "@/lib/analytics/champion";
import {
	type AnnualPosition,
	combineRelegation,
	computePromedios,
	type PromedioRelegationRules,
	type PromedioRow,
	PromediosDataError,
	promedioWindow,
	type SeasonTotals,
} from "@/lib/analytics/promedios";
import type { SeasonRulesLoose } from "@/lib/analytics/rules";

/**
 * Armado puro de la tabla de promedios que muestra la pagina: junta los totales
 * de las temporadas cerradas (`relegation_season_totals`) con los de la
 * temporada actual (`v_annual_standings`), filtra a los equipos que juegan la
 * temporada actual y llama a `computePromedios`. Sin DB ni UI; todo lo que
 * devuelve es JSON plano (se guarda en el cache de datos).
 */

/** Ventana por defecto si la temporada no trae reglamento (3 temporadas). */
export const DEFAULT_PROMEDIO_SEASONS = 3;

export interface PromedioTeam {
	id: string;
	name: string;
	slug: string;
	shortCode: string | null;
}

/** Como descendio un equipo (solo con la temporada cerrada y el descenso decidido). */
export type ClosedRelegationKind = "promedio" | "annual";

export interface PromedioTableRow extends PromedioRow {
	team: PromedioTeam;
	/** null mientras la temporada sigue en curso o si el descenso no esta decidido. */
	closedRelegation: ClosedRelegationKind | null;
}

/**
 * Avance de la temporada vigente para decidir si cerro: las fases de zonas
 * (`counts_for_annual`) y los partidos YA CARGADOS de playoffs/desempate sin terminar.
 */
export interface SeasonProgress {
	zones: readonly ZonePhaseProgress[];
	/** Partidos de playoffs o desempate cargados que todavia no terminaron. */
	pendingOther: number;
}

/**
 * La temporada cerro: todas las fases de zonas con todos sus partidos terminados y
 * ningun partido de playoffs pendiente. Funcion pura, sin depender de la hora: solo de
 * los datos cargados. El descenso se decide con las zonas (los playoffs no suman a
 * promedios ni a la anual); se exige ademas que no haya playoffs pendientes para no
 * mostrar "descendido" con la temporada todavia en juego.
 */
export function isSeasonClosed(progress: SeasonProgress): boolean {
	return zonePhasesComplete(progress.zones) && progress.pendingOther === 0;
}

/** Reglamento cargado en `season_rules` (solo lo que la pagina muestra). */
export interface PromediosRulesInfo {
	byPromedio: number;
	byAnnual: number;
	sourceUrl: string;
	/** null mientras nadie verifico el texto oficial. */
	verifiedAt: string | null;
}

export type PromediosData =
	| { status: "empty" }
	| {
			/** Faltan totales de alguna temporada de la ventana (o son incoherentes). */
			status: "incomplete";
			seasonYear: number;
			years: number[];
			missingYears: number[];
			rules: PromediosRulesInfo | null;
	  }
	| {
			status: "ok";
			seasonYear: number;
			years: number[];
			rows: PromedioTableRow[];
			rules: PromediosRulesInfo | null;
			/** Algun empate cruza el limite de la zona de descenso. */
			undecided: boolean;
			/** La temporada vigente termino (ver `isSeasonClosed`). */
			closed: boolean;
			/** Temporada cerrada pero el cupo de la tabla anual cae en un empate: no se marca. */
			annualUndecided: boolean;
	  };

export interface PromediosInput {
	/** Anio de la temporada vigente (`seasons.year_start`). */
	seasonYear: number;
	/** `season_rules.rules` ya validado (relegacion opcional), o null. */
	rules: SeasonRulesLoose | null;
	rulesInfo: PromediosRulesInfo | null;
	/** Totales de temporadas cerradas (`relegation_season_totals`). */
	closedTotals: readonly SeasonTotals[];
	/** Totales de la temporada actual (`v_annual_standings`, solo zonas). */
	currentTotals: readonly { teamId: string; points: number; played: number }[];
	/** Equipos de la temporada actual (`season_teams`). */
	participantIds: readonly string[];
	teams: readonly PromedioTeam[];
	/** Posiciones de la tabla anual de la temporada actual (solo se usan si cerro). */
	annual?: readonly AnnualPosition[];
	/** Avance de la temporada; sin el, se asume en curso. */
	progress?: SeasonProgress;
}

export function buildPromediosTable(input: PromediosInput): PromediosData {
	const { seasonYear, rules, rulesInfo } = input;
	const relegation: PromedioRelegationRules = rules?.relegation ?? {
		promedio_seasons: DEFAULT_PROMEDIO_SEASONS,
		by_promedio: 0,
	};
	const years = promedioWindow(seasonYear, relegation.promedio_seasons);

	// Solo cuentan los equipos que juegan la temporada actual: los que ya no
	// estan (descendidos, p. ej. Godoy Cruz) no se muestran ni ocupan puestos ni
	// zona de descenso (no pueden descender de nuevo).
	const participants = new Set([
		...input.participantIds,
		...input.currentTotals.map((t) => t.teamId),
	]);
	if (participants.size === 0) return { status: "empty" };

	const closed = input.closedTotals.filter(
		(t) => participants.has(t.teamId) && t.seasonYear < seasonYear,
	);
	const missingYears = years
		.filter((y) => y < seasonYear)
		.filter((y) => !closed.some((t) => t.seasonYear === y));
	if (missingYears.length > 0) {
		return {
			status: "incomplete",
			seasonYear,
			years,
			missingYears,
			rules: rulesInfo,
		};
	}

	const current = new Map(input.currentTotals.map((t) => [t.teamId, t]));
	// Sin un solo partido en toda la ventana no hay promedio que mostrar (p. ej.
	// un recien ascendido antes de debutar): no entra en la tabla ni en la zona.
	for (const id of [...participants]) {
		const played =
			(current.get(id)?.played ?? 0) +
			closed.filter((t) => t.teamId === id).reduce((n, t) => n + t.played, 0);
		if (played === 0) participants.delete(id);
	}
	if (participants.size === 0) return { status: "empty" };
	const totals: SeasonTotals[] = [
		...closed,
		// Un participante sin fila todavia no jugo: cuenta 0/0 (no se omite).
		...[...participants].map((teamId) => ({
			teamId,
			seasonYear,
			points: current.get(teamId)?.points ?? 0,
			played: current.get(teamId)?.played ?? 0,
		})),
	];

	let computed: PromedioRow[];
	try {
		computed = computePromedios(totals, relegation, seasonYear);
	} catch (e) {
		if (e instanceof PromediosDataError) {
			return {
				status: "incomplete",
				seasonYear,
				years,
				missingYears: [],
				rules: rulesInfo,
			};
		}
		throw e;
	}

	const byId = new Map(input.teams.map((t) => [t.id, t]));
	const base = computed.flatMap((r) => {
		const team = byId.get(r.teamId);
		return team ? [{ ...r, team }] : [];
	});
	const seasonClosed = input.progress ? isSeasonClosed(input.progress) : false;
	let byPromedio = new Set<string>();
	let byAnnual = new Set<string>();
	let annualUndecided = false;
	if (seasonClosed && rules?.relegation) {
		const res = combineRelegation(base, input.annual ?? [], rules.relegation);
		byPromedio = new Set(res.byPromedio);
		byAnnual = new Set(res.byAnnual);
		annualUndecided = res.annualUndecided;
	}
	const rows: PromedioTableRow[] = base.map((r) => ({
		...r,
		closedRelegation: byPromedio.has(r.teamId)
			? "promedio"
			: byAnnual.has(r.teamId)
				? "annual"
				: null,
	}));
	return {
		status: "ok",
		seasonYear,
		years,
		rows,
		rules: rulesInfo,
		undecided: rows.some((r) => r.relegationUndecided),
		closed: seasonClosed,
		annualUndecided,
	};
}
