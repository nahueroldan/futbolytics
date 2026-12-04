import { loadTeamMappings } from "../../scripts/seed-mappings";

/**
 * Datos de la base de prueba E2E. Es un subconjunto chico de la temporada 2026
 * de la Liga Profesional (6 equipos de db/seeds/team_mappings.json): dos zonas de
 * 3, partidos terminados y programados, y un par de cruces de playoffs.
 * Lo usan el seed (seed.ts) y los tests (rutas y fechas).
 */
export const EQUIPOS = loadTeamMappings().teams.slice(0, 6);

/** Zona A: equipos 0-2. Zona B: equipos 3-5. */
export const ZONA = (i: number) => (i < 3 ? "A" : "B");

/** Competencia de los datos sembrados (la LPF): sus rutas cuelgan de /{locale}/ar/liga-profesional. */
export const COMP_SCOPE = "ar";
export const COMP_SLUG = "liga-profesional";

/** Ruta de una seccion de la LPF: `rutaComp("es", "tablas", "anual")`. */
export function rutaComp(
	locale: "es" | "en",
	...partes: (string | number)[]
): string {
	return [`/${locale}`, COMP_SCOPE, COMP_SLUG, ...partes].join("/");
}

/** Dias (hora de Argentina) con partidos: sirven para fixture/dia/<fecha>. */
export const DIA_TERMINADO = "2026-01-20";
export const DIA_SIGUIENTE = "2026-01-27";
/** Dia programado a futuro, para que siga "programado" cuando corra el CI. */
export const DIA_PROGRAMADO = "2099-01-10";

export interface PartidoSeed {
	/** Indices en EQUIPOS. */
	local: number;
	visitante: number;
	fase: "apertura" | "apertura-playoffs";
	ronda: number;
	kickoffUtc: string;
	/** null = programado. */
	resultado: [number, number] | null;
	/** Goles y tarjetas (solo de partidos terminados). Sin la clave = sin detalle. */
	eventos?: EventoSeed[];
}

export interface EventoSeed {
	tipo: "goal" | "penalty_goal" | "own_goal" | "yellow_card" | "red_card";
	equipo: "local" | "visitante";
	minuto: number;
	extra?: number;
	jugador: string;
	dorsal: number | null;
}

export const PARTIDOS: PartidoSeed[] = [
	// Zonas, fecha 1 (terminada).
	{
		local: 0,
		visitante: 1,
		fase: "apertura",
		ronda: 1,
		kickoffUtc: "2026-01-20T18:00:00.000Z",
		resultado: [2, 1],
		eventos: [
			{
				tipo: "goal",
				equipo: "local",
				minuto: 12,
				jugador: "Juan Perez",
				dorsal: 9,
			},
			{
				tipo: "yellow_card",
				equipo: "visitante",
				minuto: 33,
				jugador: "Luis Gomez",
				dorsal: 5,
			},
			{
				tipo: "penalty_goal",
				equipo: "visitante",
				minuto: 45,
				extra: 2,
				jugador: "Diego Ruiz",
				dorsal: 10,
			},
			{
				tipo: "goal",
				equipo: "local",
				minuto: 78,
				jugador: "Mateo Silva",
				dorsal: 11,
			},
		],
	},
	{
		local: 3,
		visitante: 4,
		fase: "apertura",
		ronda: 1,
		kickoffUtc: "2026-01-20T20:00:00.000Z",
		resultado: [0, 0],
	},
	// Zonas, fecha 2 (terminada).
	{
		local: 1,
		visitante: 2,
		fase: "apertura",
		ronda: 2,
		kickoffUtc: "2026-01-27T18:00:00.000Z",
		resultado: [1, 3],
		eventos: [
			{
				tipo: "goal",
				equipo: "visitante",
				minuto: 8,
				jugador: "Tomas Vega",
				dorsal: 7,
			},
			{
				tipo: "own_goal",
				equipo: "visitante",
				minuto: 40,
				jugador: "Hugo Sosa",
				dorsal: 2,
			},
			{
				tipo: "red_card",
				equipo: "local",
				minuto: 61,
				jugador: "Pablo Mora",
				dorsal: 4,
			},
			{
				tipo: "goal",
				equipo: "visitante",
				minuto: 85,
				jugador: "Tomas Vega",
				dorsal: 7,
			},
		],
	},
	{
		local: 4,
		visitante: 5,
		fase: "apertura",
		ronda: 2,
		kickoffUtc: "2026-01-27T20:00:00.000Z",
		resultado: [2, 2],
	},
	// Zonas, fecha 3 (programada).
	{
		local: 2,
		visitante: 0,
		fase: "apertura",
		ronda: 3,
		kickoffUtc: `${DIA_PROGRAMADO}T18:00:00.000Z`,
		resultado: null,
	},
	{
		local: 5,
		visitante: 3,
		fase: "apertura",
		ronda: 3,
		kickoffUtc: `${DIA_PROGRAMADO}T20:00:00.000Z`,
		resultado: null,
	},
	// Playoffs: dos cruces de octavos terminados y uno de cuartos programado.
	{
		local: 0,
		visitante: 5,
		fase: "apertura-playoffs",
		ronda: 1,
		kickoffUtc: "2026-02-10T18:00:00.000Z",
		resultado: [2, 1],
	},
	{
		local: 2,
		visitante: 3,
		fase: "apertura-playoffs",
		ronda: 1,
		kickoffUtc: "2026-02-10T20:00:00.000Z",
		resultado: [0, 1],
	},
	{
		local: 0,
		visitante: 3,
		fase: "apertura-playoffs",
		ronda: 2,
		kickoffUtc: `${DIA_PROGRAMADO}T22:00:00.000Z`,
		resultado: null,
	},
];

/** Rutas publicas que se prueban, con el status esperado. */
export const RUTAS: { nombre: string; ruta: string; status: number }[] = [
	{ nombre: "home", ruta: "/es", status: 200 },
	{ nombre: "tablas", ruta: rutaComp("es", "tablas"), status: 200 },
	{ nombre: "fixture", ruta: rutaComp("es", "fixture"), status: 200 },
	{
		nombre: "fixture-dia",
		ruta: rutaComp("es", "fixture", "dia", DIA_TERMINADO),
		status: 200,
	},
	{ nombre: "llaves", ruta: rutaComp("es", "llaves"), status: 200 },
	{ nombre: "equipos", ruta: "/es/equipos", status: 200 },
	{
		nombre: "equipo",
		ruta: `/es/equipos/${EQUIPOS[0].slug}`,
		status: 200,
	},
	// Ficha con plantel y formacion 3-5-2 (EQUIPOS[3]), sin nada cargado (EQUIPOS[1]) y en ingles.
	{
		nombre: "equipo-3-5-2",
		ruta: `/es/equipos/${EQUIPOS[3].slug}`,
		status: 200,
	},
	{
		nombre: "equipo-sin-plantel",
		ruta: `/es/equipos/${EQUIPOS[1].slug}`,
		status: 200,
	},
	// Plantel de 47 jugadores sin alineaciones (EQUIPOS[2]): alto de la ficha en movil.
	{
		nombre: "equipo-plantel-grande",
		ruta: `/es/equipos/${EQUIPOS[2].slug}`,
		status: 200,
	},
	// Plantel de 11 jugadores (EQUIPOS[4]): en movil los grupos arrancan abiertos.
	{
		nombre: "equipo-plantel-chico",
		ruta: `/es/equipos/${EQUIPOS[4].slug}`,
		status: 200,
	},
	{
		nombre: "equipo-en",
		ruta: `/en/equipos/${EQUIPOS[0].slug}`,
		status: 200,
	},
	{
		nombre: "cara-a-cara",
		ruta: `/es/equipos/${EQUIPOS[0].slug}/vs/${EQUIPOS[3].slug}`,
		status: 200,
	},
	{ nombre: "tablas-en", ruta: rutaComp("en", "tablas"), status: 200 },
	{ nombre: "promedios", ruta: rutaComp("es", "promedios"), status: 200 },
	{
		nombre: "tablas-anual",
		ruta: rutaComp("es", "tablas", "anual"),
		status: 200,
	},
	{ nombre: "404", ruta: "/es/no-existe", status: 404 },
	{ nombre: "404-competencia", ruta: "/es/ar/nada/tablas", status: 404 },
];
