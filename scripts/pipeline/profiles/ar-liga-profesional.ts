import type { CompetitionProfile } from "./types";

/** Liga Profesional Argentina: Apertura y Clausura (2 zonas de 15) con playoffs. */
export const AR_LIGA_PROFESIONAL: CompetitionProfile = {
	key: "ar/liga-profesional",
	scope: "ar",
	leagueSlug: "liga-profesional",
	syncSource: "lpf",
	enabled: true,
	sources: ["promiedos", "espn"],
	espn: {
		leagueSlug: "arg.1",
		seasonSlugs: {
			"torneo-apertura": { phase: "apertura", stage: null },
			"torneo-clausura": { phase: "clausura", stage: null },
			"apertura---round-of-16": { phase: "apertura-playoffs", stage: 1 },
			"apertura---quarterfinals": { phase: "apertura-playoffs", stage: 2 },
			"apertura---semifinals": { phase: "apertura-playoffs", stage: 3 },
			"apertura---final": { phase: "apertura-playoffs", stage: 4 },
			"clausura---round-of-16": { phase: "clausura-playoffs", stage: 1 },
			"clausura---quarterfinals": { phase: "clausura-playoffs", stage: 2 },
			"clausura---semifinals": { phase: "clausura-playoffs", stage: 3 },
			"clausura---final": { phase: "clausura-playoffs", stage: 4 },
		},
		standingsTypes: [
			{ seasonType: 1, phase: "apertura" },
			{ seasonType: 6, phase: "clausura" },
		],
	},
	invariants: {
		teams: 30,
		zoneRounds: 16,
		zones: 2,
		regularPhases: ["apertura", "clausura"],
	},
	rules: { relegation: true, playoffs: true },
	// Planteles de ESPN (arg.1): 29-50 jugadores por equipo medidos en el spike.
	roster: { minPlayers: 15, maxPlayers: 60 },
	// Alineaciones: ~500 partidos de backfill inicial a 60 por corrida; 10 en `results`.
	lineups: { maxPerRun: 60, resultsMaxPerRun: 10 },
	// Promedios: solo las fases de zonas suman (los playoffs no). 2024 fue un unico
	// torneo de 28 equipos (27 fechas); 2025 y 2026 fueron Apertura (type 1) + Clausura
	// (type 6). 2026 (verificado en ESPN arg.1 standings?season=2026 el 2026-12-14: tipos
	// 1 y 6, 30 equipos y 32 PJ cada uno) se carga para pasar a 2027, cuando 2026 sea una
	// temporada cerrada de la ventana de promedios.
	relegationTotals: {
		2024: {
			standingsTypes: [1],
			scoreboardSlugs: ["2024-argentine-liga-profesional"],
		},
		2025: {
			standingsTypes: [1, 6],
			scoreboardSlugs: ["torneo-apertura", "torneo-clausura"],
		},
		2026: {
			standingsTypes: [1, 6],
			scoreboardSlugs: ["torneo-apertura", "torneo-clausura"],
		},
	},
};
