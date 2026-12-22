import type { CompetitionProfile } from "./types";

/**
 * Copa Argentina (ESPN `arg.copa`). DESHABILITADO: solo datos. Fuente de la estructura:
 * core API de ESPN consultada el 2026-12-21 (el scoreboard da 403 desde la maquina del
 * dueño, asi que NO hay captura real en `tests/fixtures`).
 *
 * Eliminacion directa a partido unico (sin ida y vuelta, `legs = 1`): 64 equipos,
 * dieciseisavos de 64 (`round-of-64`) a la final (`final`), rondas 1 a 6 de la fase
 * `eliminatorias`. Sin tablas de posiciones. Cruces esperados por ronda:
 * 32, 16, 8, 4, 2 y 1.
 *
 * PENDIENTE calibrar con una captura real: `zoneRounds` (no aplica; valor de relleno)
 * y `regularPhases` (`[]`: la copa no tiene fases de zonas). Penales: ESPN los informa
 * en `shootoutScore` y el parser ya los lee.
 */
export const AR_COPA_ARGENTINA: CompetitionProfile = {
	key: "ar/copa-argentina",
	scope: "ar",
	leagueSlug: "ar-copa-argentina",
	syncSource: "copa-argentina",
	// DESHABILITADO: solo datos, sin publicar. Corre a mano con
	// `--competition=ar/copa-argentina` (no lo recorre el job programado).
	enabled: false,
	// Decision por defecto (a confirmar con el dueño): horarios en hora de Argentina.
	displayTimeZone: {
		id: "America/Argentina/Buenos_Aires",
		label: { es: "hora de Argentina", en: "Argentina time" },
	},
	// Solo ESPN: Promiedos no se configura para esta competencia.
	sources: ["espn"],
	espn: {
		leagueSlug: "arg.copa",
		seasonSlugs: {
			"round-of-64": { phase: "eliminatorias", stage: 1 },
			"round-of-32": { phase: "eliminatorias", stage: 2 },
			"round-of-16": { phase: "eliminatorias", stage: 3 },
			quarterfinals: { phase: "eliminatorias", stage: 4 },
			semifinals: { phase: "eliminatorias", stage: 5 },
			final: { phase: "eliminatorias", stage: 6 },
		},
		standingsTypes: [],
	},
	invariants: {
		// 64 equipos en el cuadro; sin zonas ni tablas.
		teams: 64,
		zoneRounds: 1,
		zones: 1,
		// La copa no tiene fases de zonas (y los invariantes de fechas no aplican).
		regularPhases: [],
		knockout: [{ phase: "eliminatorias", legs: 1, ties: [32, 16, 8, 4, 2, 1] }],
	},
	// Sin descenso ni playoffs de reglamento.
	rules: { relegation: false, playoffs: false },
	// Sin `roster` ni `lineups` (todavia): solo partidos y posiciones.
};
