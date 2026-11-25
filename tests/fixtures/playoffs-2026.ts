import type { BracketMatch } from "@/lib/analytics/bracket";

/**
 * Playoffs 2026 tal como estan en la base (fecha en hora de Argentina; los
 * penales no se guardan). Los ids son nombres cortos para leer los tests.
 */
function m(
	round: number,
	when: string,
	home: string,
	hs: number | null,
	as: number | null,
	away: string,
): BracketMatch {
	return {
		id: `${round}-${home}-${away}`,
		round,
		date: new Date(`2026-${when}:00-03:00`).toISOString(),
		status: hs === null ? "scheduled" : "finished",
		homeId: home,
		awayId: away,
		homeScore: hs,
		awayScore: as,
	};
}

export const APERTURA: BracketMatch[] = [
	m(1, "05-09T16:30", "Talleres", 0, 1, "Belgrano"),
	m(1, "05-09T19:00", "Boca", 2, 3, "Huracan"),
	m(1, "05-09T21:30", "Rivadavia", 1, 2, "Union"),
	m(1, "05-09T22:15", "Argentinos", 2, 0, "Lanus"),
	m(1, "05-10T15:00", "RosarioCentral", 3, 1, "Independiente"),
	m(1, "05-10T17:00", "Estudiantes", 0, 1, "Racing"),
	m(1, "05-10T19:00", "River", 2, 2, "SanLorenzo"),
	m(1, "05-10T21:30", "Velez", 0, 1, "GimnasiaLP"),
	m(2, "05-12T19:00", "Belgrano", 2, 0, "Union"),
	m(2, "05-12T21:30", "Argentinos", 1, 0, "Huracan"),
	m(2, "05-13T18:45", "RosarioCentral", 2, 1, "Racing"),
	m(2, "05-13T21:45", "River", 2, 0, "GimnasiaLP"),
	m(3, "05-16T19:30", "River", 1, 0, "RosarioCentral"),
	m(3, "05-17T17:00", "Argentinos", 1, 1, "Belgrano"),
	m(4, "05-24T15:30", "River", 2, 3, "Belgrano"),
];

export const CLAUSURA: BracketMatch[] = [
	m(1, "11-20T20:00", "Velez", 2, 2, "Belgrano"),
	m(1, "11-21T15:00", "Defensa", 0, 1, "Barracas"),
	m(1, "11-21T17:00", "Argentinos", 1, 2, "Independiente"),
	m(1, "11-22T16:00", "RosarioCentral", 3, 1, "GimnasiaMendoza"),
	m(1, "11-22T19:00", "River", 3, 1, "Lanus"),
	m(1, "11-22T22:00", "Instituto", 2, 1, "Huracan"),
	m(1, "11-23T17:00", "GimnasiaLP", 4, 2, "Newells"),
	m(1, "11-25T21:00", "Boca", null, null, "Rivadavia"),
	m(2, "11-29T17:00", "Instituto", null, null, "River"),
	m(2, "11-29T17:00", "RosarioCentral", null, null, "Barracas"),
	m(2, "11-29T17:00", "Velez", null, null, "Independiente"),
];
