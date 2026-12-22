import type { CompetitionProfile } from "./types";

/**
 * Supercopa Argentina (ESPN `arg.supercopa`). DESHABILITADO: solo datos. Fuente de la
 * estructura: core API de ESPN consultada el 2026-12-21 (el scoreboard da 403 desde la
 * maquina del dueño, asi que NO hay captura real en `tests/fixtures`).
 *
 * Un unico partido (la final, slug de season de ESPN `2026-argentine-supercopa`: lleva el
 * año, asi que el mapa hay que actualizarlo en cada edicion). No incluida a proposito:
 * `arg.supercopa.internacional` (ESPN no lista equipos).
 *
 * PENDIENTE calibrar con una captura real: `zoneRounds` (no aplica; relleno).
 */
export const AR_SUPERCOPA_ARGENTINA: CompetitionProfile = {
	key: "ar/supercopa-argentina",
	scope: "ar",
	leagueSlug: "ar-supercopa-argentina",
	syncSource: "supercopa-argentina",
	// DESHABILITADO: solo datos, sin publicar. Corre a mano con
	// `--competition=ar/supercopa-argentina` (no lo recorre el job programado).
	enabled: false,
	// Decision por defecto (a confirmar con el dueño): horarios en hora de Argentina.
	displayTimeZone: {
		id: "America/Argentina/Buenos_Aires",
		label: { es: "hora de Argentina", en: "Argentina time" },
	},
	// Solo ESPN: Promiedos no se configura para esta competencia.
	sources: ["espn"],
	espn: {
		leagueSlug: "arg.supercopa",
		seasonSlugs: {
			"2026-argentine-supercopa": { phase: "final", stage: 1 },
		},
		standingsTypes: [],
	},
	invariants: {
		// Dos equipos en un partido unico; sin zonas ni tablas.
		teams: 2,
		zoneRounds: 1,
		zones: 1,
		regularPhases: [],
		knockout: [{ phase: "final", legs: 1, ties: [1] }],
	},
	// Sin descenso ni playoffs de reglamento.
	rules: { relegation: false, playoffs: false },
	// Sin `roster` ni `lineups` (todavia): solo partidos y posiciones.
};
