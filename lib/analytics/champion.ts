import type { StandingRow, TeamRef } from "@/lib/data/types";

/**
 * Reglamento de Torneos 2026, art. 24.2: el primero de la Tabla General (puntos
 * de las fases de zonas de Apertura y Clausura) al terminar ambas fases es
 * "Campeon de Liga". Son dos fases de zonas con `counts_for_annual`.
 */
export const ZONE_PHASES_REQUIRED = 2;

/** Avance de una fase de zonas: partidos totales y finished. */
export interface ZonePhaseProgress {
	slug: string;
	total: number;
	finished: number;
}

/** Ambas fases de zonas existen con partidos y todos estan finished. */
export function zonePhasesComplete(
	phases: readonly ZonePhaseProgress[],
	required = ZONE_PHASES_REQUIRED,
): boolean {
	return (
		phases.length >= required &&
		phases.every((p) => p.total > 0 && p.finished === p.total)
	);
}

/**
 * Campeon de Liga: el primero de la tabla anual, solo si ambas fases de zonas
 * terminaron y esta solo en la cima (`tie_unresolved` false y ninguna otra fila
 * en la posicion 1; un empate sin resolver no se corona). Si no, null.
 */
export function leagueChampion(
	phases: readonly ZonePhaseProgress[],
	annual: readonly StandingRow[],
): TeamRef | null {
	if (!zonePhasesComplete(phases)) return null;
	const top = annual.filter((r) => r.position === 1);
	if (top.length !== 1 || top[0].tieUnresolved) return null;
	return top[0].team;
}
