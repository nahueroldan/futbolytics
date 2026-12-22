import type { CompetitionProfile } from "./types";

/**
 * Primera Nacional (ESPN `arg.2`, segunda division). DESHABILITADO: solo datos.
 * Fuente de la estructura: core API de ESPN consultada el 2026-12-21 (el scoreboard da
 * 403 desde la maquina del dueño, asi que NO hay captura real en `tests/fixtures`).
 *
 * - Fase regular (`regular-season`): 2 zonas de 18 equipos (36), tabla con
 *   `seasonType` 1.
 * - Torneo Reducido (`torneo-reducido---*`): primera ronda, cuartos, semifinales y
 *   finales (rondas 1 a 4 de `reducido`), partido unico.
 * - Final por el campeonato (`championship-final`): fase `final`, partido unico.
 *
 * PENDIENTE calibrar con una captura real: `regularPhases` (queda `[]`: no se valida
 * por fecha) y `zoneRounds` (valor aproximado: 17 fechas por zona de 18), y los cruces
 * esperados de `knockout` (no se declara: no hay certeza del nº de cruces por ronda).
 * Mientras tanto `checkSnapshotInvariants` no exige fechas completas.
 */
export const AR_PRIMERA_NACIONAL: CompetitionProfile = {
	key: "ar/primera-nacional",
	scope: "ar",
	leagueSlug: "ar-primera-nacional",
	syncSource: "primera-nacional",
	// DESHABILITADO: solo datos, sin publicar. Corre a mano con
	// `--competition=ar/primera-nacional` (no lo recorre el job programado).
	enabled: false,
	// Decision por defecto (a confirmar con el dueño): horarios en hora de Argentina.
	displayTimeZone: {
		id: "America/Argentina/Buenos_Aires",
		label: { es: "hora de Argentina", en: "Argentina time" },
	},
	// Solo ESPN: Promiedos no se configura para esta competencia.
	sources: ["espn"],
	espn: {
		leagueSlug: "arg.2",
		seasonSlugs: {
			"regular-season": { phase: "zonas", stage: null },
			"torneo-reducido---first-round": { phase: "reducido", stage: 1 },
			"torneo-reducido---quarterfinals": { phase: "reducido", stage: 2 },
			"torneo-reducido---semifinals": { phase: "reducido", stage: 3 },
			"torneo-reducido---finals": { phase: "reducido", stage: 4 },
			"championship-final": { phase: "final", stage: 1 },
		},
		standingsTypes: [{ seasonType: 1, phase: "zonas" }],
	},
	invariants: {
		// 36 equipos en 2 zonas de 18.
		teams: 36,
		// Medido el 2026-12-22 con el backfill real (648 partidos de zonas): las fechas
		// derivadas llegan a 38 (la fuente no informa la fecha y los postergados
		// corren la derivacion) y ninguna pasa de 18 partidos. Margen hasta 40.
		zoneRounds: 40,
		zones: 2,
		regularPhases: ["zonas"],
	},
	// Sin descenso ni playoffs de reglamento.
	rules: { relegation: false, playoffs: false },
	// Sin `roster` ni `lineups` (todavia): solo partidos y posiciones.
};
