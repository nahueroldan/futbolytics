import type { CompetitionProfile } from "./types";

/**
 * CONMEBOL Libertadores (ESPN `conmebol.libertadores`). HABILITADO desde que la
 * competencia se publica (`status: "live"` en `lib/competitions.ts`): el job
 * programado la recorre despues de la Liga Profesional. Antes de publicarla estaba
 * deshabilitada y solo corria a mano con `--competition=conmebol/libertadores`
 * (sigue pudiendo hacerlo).
 *
 * Estructura de una edicion (medida sobre la edicion 2026 de ESPN, 155 partidos):
 * - Rondas previas (`first-stage`, `second-stage`, `third-stage`): cruces de ida y
 *   vuelta; `previa` con rondas 1 a 3 (la cantidad de cruces varia por edicion).
 * - Fase de grupos (`group-stage`): 8 grupos de 4 equipos, 6 fechas, todos contra
 *   todos de local y visitante (el mismo par se repite con localia invertida).
 * - Octavos, cuartos y semifinales (`round-of-16`, `quarterfinals`, `semifinals`):
 *   ida y vuelta, rondas 1 a 3 de `eliminatorias`; con empate global define la tanda
 *   de penales (`shootoutScore` en la vuelta).
 * - Final (`final`): partido unico en sede neutral, fase propia porque
 *   `season_phases.legs` es por fase.
 *
 * Las fases de ida y vuelta (y los grupos, que repiten el par con la localia
 * invertida) llevan `legs = 2` en la base: `write.ts` no toma el partido invertido
 * como correccion de localia sino como la otra pierna.
 */
export const CONMEBOL_LIBERTADORES: CompetitionProfile = {
	key: "conmebol/libertadores",
	scope: "conmebol",
	leagueSlug: "conmebol-libertadores",
	syncSource: "libertadores",
	enabled: true,
	// Decision por defecto (a confirmar con el dueño): horarios en hora de Argentina,
	// como la Liga Profesional, porque el publico es argentino.
	displayTimeZone: {
		id: "America/Argentina/Buenos_Aires",
		label: { es: "hora de Argentina", en: "Argentina time" },
	},
	// Solo ESPN: Promiedos no cubre la competencia. ESPN es la fuente primaria.
	sources: ["espn"],
	espn: {
		leagueSlug: "conmebol.libertadores",
		seasonSlugs: {
			"first-stage": { phase: "previa", stage: 1 },
			"second-stage": { phase: "previa", stage: 2 },
			"third-stage": { phase: "previa", stage: 3 },
			"group-stage": { phase: "grupos", stage: null },
			"round-of-16": { phase: "eliminatorias", stage: 1 },
			quarterfinals: { phase: "eliminatorias", stage: 2 },
			semifinals: { phase: "eliminatorias", stage: 3 },
			final: { phase: "final", stage: 1 },
		},
		// "Season type" de ESPN con tabla de posiciones: 4 = Group Stage (los demas
		// tienen `hasStandings: false`).
		standingsTypes: [{ seasonType: 4, phase: "grupos" }],
	},
	invariants: {
		// Fase de grupos: 32 equipos en 8 grupos de 4, 6 fechas.
		teams: 32,
		zoneRounds: 6,
		zones: 8,
		regularPhases: ["grupos"],
		knockout: [
			// Las rondas previas no tienen un numero fijo de cruces.
			{ phase: "previa", legs: 2, ties: [null, null, null] },
			{ phase: "eliminatorias", legs: 2, ties: [8, 4, 2] },
			{ phase: "final", legs: 1, ties: [1] },
		],
	},
	// Sin descenso ni playoffs de reglamento: una copa.
	rules: { relegation: false, playoffs: false },
	// Planteles y alineaciones: mismos endpoints de ESPN que la LPF.
	roster: { minPlayers: 15, maxPlayers: 60 },
	lineups: { maxPerRun: 60, resultsMaxPerRun: 10 },
};
