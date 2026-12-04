import type { MatchEvent } from "@/lib/data/types";

/** "45'" o "45+2'" (adicional). */
export function minuteLabel(e: Pick<MatchEvent, "minute" | "minuteExtra">) {
	return e.minuteExtra ? `${e.minute}+${e.minuteExtra}'` : `${e.minute}'`;
}

export function winnerSide(m: {
	homeScore: number | null;
	awayScore: number | null;
	homePenalties?: number | null;
	awayPenalties?: number | null;
}): "home" | "away" | null {
	if (m.homeScore === null || m.awayScore === null) return null;
	if (m.homeScore > m.awayScore) return "home";
	if (m.awayScore > m.homeScore) return "away";
	// Empate en el marcador: define la tanda de penales, si esta guardada.
	const hp = m.homePenalties;
	const ap = m.awayPenalties;
	if (hp == null || ap == null || hp === ap) return null;
	return hp > ap ? "home" : "away";
}

export type DetailState = "events" | "noGoals" | "unavailable";

/**
 * Que mostrar en el detalle: los eventos si hay; "Sin goles" solo si el
 * marcador es 0-0 y no hay nada cargado; "Sin detalle" si hay goles en el
 * marcador pero no eventos (no se inventa nada).
 */
export function detailState(
	m: { homeScore: number | null; awayScore: number | null },
	events: readonly MatchEvent[] | undefined,
): DetailState {
	if (events && events.length > 0) return "events";
	return m.homeScore === 0 && m.awayScore === 0 ? "noGoals" : "unavailable";
}

export interface DetailRow {
	event: MatchEvent;
	side: "home" | "away";
}

/** Eventos con su lado (espejado al marcador), en el orden recibido. */
export function detailRows(
	m: { homeId: string },
	events: readonly MatchEvent[],
): DetailRow[] {
	return events.map((event) => ({
		event,
		side: event.teamId === m.homeId ? "home" : "away",
	}));
}
