import type { CompetitionProfile } from "./types";

/**
 * Primera B Metropolitana (ESPN `arg.3`, tercera division). DESHABILITADO: solo datos.
 * Fuente de la estructura: core API de ESPN consultada el 2026-12-21 (el scoreboard da
 * 403 desde la maquina del dueño, asi que NO hay captura real en `tests/fixtures`).
 *
 * - Fase regular (`regular-season`): una sola tabla de 22 equipos (`seasonType` 1).
 * - Playoffs de ascenso (`promotion-playoffs---*`): primera ronda, semifinales y
 *   finales (rondas 1 a 3 de `ascenso`), partido unico.
 * - Finales: `super-final` (ronda 1) y `second-promotion-final` (ronda 2) en la fase
 *   `final`.
 *
 * PENDIENTE calibrar con una captura real: `regularPhases` (queda `[]`) y `zoneRounds`
 * (valor aproximado: 21 fechas de todos contra todos con 22 equipos), y los cruces
 * esperados de `knockout` (no se declara: no hay certeza).
 */
export const AR_PRIMERA_B: CompetitionProfile = {
	key: "ar/primera-b",
	scope: "ar",
	leagueSlug: "ar-primera-b",
	syncSource: "primera-b",
	// DESHABILITADO: solo datos, sin publicar. Corre a mano con
	// `--competition=ar/primera-b` (no lo recorre el job programado).
	enabled: false,
	// Decision por defecto (a confirmar con el dueño): horarios en hora de Argentina.
	displayTimeZone: {
		id: "America/Argentina/Buenos_Aires",
		label: { es: "hora de Argentina", en: "Argentina time" },
	},
	// Solo ESPN: Promiedos no se configura para esta competencia.
	sources: ["espn"],
	espn: {
		leagueSlug: "arg.3",
		seasonSlugs: {
			"regular-season": { phase: "zonas", stage: null },
			"promotion-playoffs---first-round": { phase: "ascenso", stage: 1 },
			"promotion-playoffs---semifinals": { phase: "ascenso", stage: 2 },
			"promotion-playoffs---finals": { phase: "ascenso", stage: 3 },
			"super-final": { phase: "final", stage: 1 },
			"second-promotion-final": { phase: "final", stage: 2 },
		},
		standingsTypes: [{ seasonType: 1, phase: "zonas" }],
	},
	invariants: {
		// 22 equipos en una sola tabla.
		teams: 22,
		// Aproximado (todos contra todos, 21 fechas): pendiente calibrar con una captura real.
		zoneRounds: 21,
		zones: 1,
		// Pendiente calibrar con una captura real: sin fases validadas por fecha.
		regularPhases: [],
	},
	// Sin descenso ni playoffs de reglamento.
	rules: { relegation: false, playoffs: false },
	// Sin `roster` ni `lineups` (todavia): solo partidos y posiciones.
};
