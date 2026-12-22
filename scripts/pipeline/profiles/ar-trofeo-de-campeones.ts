import type { CompetitionProfile } from "./types";

/**
 * Trofeo de Campeones de la Liga Profesional (ESPN `arg.trofeo_de_la_campeones`).
 * DESHABILITADO: solo datos. Fuente de la estructura: core API de ESPN consultada el
 * 2026-12-21 (el scoreboard da 403 desde la maquina del dueño, asi que NO hay captura
 * real en `tests/fixtures`).
 *
 * Un unico partido (`final`, ronda 1) entre los campeones de los dos torneos.
 * No incluida a proposito: `arg.copa_de_la_superliga` (una sola edicion, 2020).
 *
 * PENDIENTE calibrar con una captura real: `zoneRounds` (no aplica; relleno).
 */
export const AR_TROFEO_DE_CAMPEONES: CompetitionProfile = {
	key: "ar/trofeo-de-campeones",
	scope: "ar",
	leagueSlug: "ar-trofeo-de-campeones",
	syncSource: "trofeo-de-campeones",
	// DESHABILITADO: solo datos, sin publicar. Corre a mano con
	// `--competition=ar/trofeo-de-campeones` (no lo recorre el job programado).
	enabled: false,
	// Decision por defecto (a confirmar con el dueño): horarios en hora de Argentina.
	displayTimeZone: {
		id: "America/Argentina/Buenos_Aires",
		label: { es: "hora de Argentina", en: "Argentina time" },
	},
	// Solo ESPN: Promiedos no se configura para esta competencia.
	sources: ["espn"],
	espn: {
		leagueSlug: "arg.trofeo_de_la_campeones",
		seasonSlugs: {
			final: { phase: "final", stage: 1 },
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
