import { getCompetitionByKey } from "../../lib/competitions";
import { loadTeamMappings } from "../../scripts/seed-mappings";

/**
 * Datos de la base de prueba E2E. Es un subconjunto chico de la temporada 2026
 * de la Liga Profesional (6 equipos de db/seeds/team_mappings.json): dos zonas de
 * 3, partidos terminados y programados, y un par de cruces de playoffs.
 * Lo usan el seed (seed.ts) y los tests (rutas y fechas).
 */
const TODOS = loadTeamMappings().teams;
export const EQUIPOS = TODOS.slice(0, 6);

/**
 * Los 30 equipos reales (como en produccion): se crean todos para que /equipos
 * muestre el carrusel completo. Solo los 6 de EQUIPOS tienen partidos.
 */
export const EQUIPOS_TODOS = TODOS;

/**
 * Copa Libertadores (capturas reales de ESPN, ver `seedLibertadores` en seed.ts): los 40
 * clubes no argentinos. Solo aparecen en /equipos (y en el sitemap) cuando la competencia
 * esta `live` en el catalogo; en `preview` el sitio no los muestra.
 */
export const EQUIPOS_LIBERTADORES = loadTeamMappings(
	"db/seeds/team_mappings_conmebol.json",
).teams;
export const LIBERTADORES_LIVE =
	getCompetitionByKey("conmebol/libertadores")?.status === "live";
export const LIB_SCOPE = "conmebol";
export const LIB_SLUG = "libertadores";

/** Ruta de una seccion de la Libertadores: `rutaLib("es", "tablas", "grupo-a")`. */
export function rutaLib(
	locale: "es" | "en",
	...partes: (string | number)[]
): string {
	return [`/${locale}`, LIB_SCOPE, LIB_SLUG, ...partes].join("/");
}

/**
 * Copas argentinas de eliminacion directa (sin grupos ni tablas): Copa Argentina,
 * Supercopa y Trofeo de Campeones. Partidos sinteticos entre equipos de la LPF (ver
 * `seedCopasArgentinas`). Solo se ven si su entrada del catalogo esta `live`.
 */
export const COPAS_AR_LIVE =
	getCompetitionByKey("ar/copa-argentina")?.status === "live";

export interface CopaArSeed {
	slug: string;
	leagueSlug: string;
	nombre: string;
	fase: string;
	partidos: Pick<
		PartidoSeed,
		"local" | "visitante" | "ronda" | "kickoffUtc" | "resultado"
	>[];
}

export const COPAS_AR: CopaArSeed[] = [
	{
		slug: "copa-argentina",
		leagueSlug: "ar-copa-argentina",
		nombre: "Copa Argentina",
		fase: "eliminatorias",
		partidos: [
			{
				local: 0,
				visitante: 1,
				ronda: 3,
				kickoffUtc: "2026-02-10T22:00:00Z",
				resultado: [2, 0],
			},
			{
				local: 2,
				visitante: 3,
				ronda: 3,
				kickoffUtc: "2026-02-11T22:00:00Z",
				resultado: [1, 3],
			},
			{
				local: 4,
				visitante: 5,
				ronda: 3,
				kickoffUtc: "2099-02-12T22:00:00Z",
				resultado: null,
			},
		],
	},
	{
		slug: "supercopa-argentina",
		leagueSlug: "ar-supercopa-argentina",
		nombre: "Supercopa Argentina",
		fase: "final",
		partidos: [
			{
				local: 0,
				visitante: 3,
				ronda: 1,
				kickoffUtc: "2026-02-20T22:00:00Z",
				resultado: [1, 0],
			},
		],
	},
	{
		slug: "trofeo-de-campeones",
		leagueSlug: "ar-trofeo-de-campeones",
		nombre: "Trofeo de Campeones",
		fase: "final",
		partidos: [
			{
				local: 1,
				visitante: 4,
				ronda: 1,
				kickoffUtc: "2099-03-01T22:00:00Z",
				resultado: null,
			},
		],
	},
];

/**
 * Divisiones argentinas (formato `division`): Primera Nacional (2 zonas y reducido) y
 * Primera B (una sola tabla y playoffs de ascenso a ida y vuelta). Partidos sinteticos
 * entre equipos de la LPF (ver `seedDivisionesArgentinas`). Solo se ven si su entrada del
 * catalogo esta `live`.
 */
export const DIVISIONES_AR_LIVE =
	getCompetitionByKey("ar/primera-nacional")?.status === "live";

export interface PartidoDivisionSeed {
	fase: string;
	local: number;
	visitante: number;
	ronda: number;
	kickoffUtc: string;
	resultado: [number, number] | null;
	leg?: 1 | 2;
	tieKey?: string;
}

export interface DivisionArSeed {
	slug: string;
	leagueSlug: string;
	nombre: string;
	/** Zona (A/B) de cada equipo de EQUIPOS; en una tabla unica todas son "B" como en ESPN. */
	zonas: Record<number, string>;
	partidos: PartidoDivisionSeed[];
}

export const DIVISIONES_AR: DivisionArSeed[] = [
	{
		slug: "primera-nacional",
		leagueSlug: "ar-primera-nacional",
		nombre: "Primera Nacional",
		zonas: { 0: "A", 1: "A", 2: "A", 3: "B", 4: "B", 5: "B" },
		partidos: [
			{
				fase: "zonas",
				local: 0,
				visitante: 1,
				ronda: 1,
				kickoffUtc: "2026-02-01T22:00:00Z",
				resultado: [2, 0],
			},
			{
				fase: "zonas",
				local: 1,
				visitante: 2,
				ronda: 2,
				kickoffUtc: "2026-02-08T22:00:00Z",
				resultado: [1, 1],
			},
			{
				fase: "zonas",
				local: 3,
				visitante: 4,
				ronda: 1,
				kickoffUtc: "2026-02-01T22:00:00Z",
				resultado: [0, 1],
			},
			// Reducido: cuartos (ronda 2) ida y vuelta, la vuelta sin jugar.
			{
				fase: "reducido",
				local: 0,
				visitante: 4,
				ronda: 2,
				kickoffUtc: "2026-11-01T22:00:00Z",
				resultado: [1, 0],
				leg: 1,
				tieKey: "reducido:a:b",
			},
			{
				fase: "reducido",
				local: 4,
				visitante: 0,
				ronda: 2,
				kickoffUtc: "2099-11-08T22:00:00Z",
				resultado: null,
				leg: 2,
				tieKey: "reducido:a:b",
			},
		],
	},
	{
		slug: "primera-b",
		leagueSlug: "ar-primera-b",
		nombre: "Primera B",
		zonas: { 0: "B", 1: "B", 2: "B", 3: "B", 4: "B", 5: "B" },
		partidos: [
			{
				fase: "zonas",
				local: 0,
				visitante: 1,
				ronda: 1,
				kickoffUtc: "2026-02-01T22:00:00Z",
				resultado: [3, 1],
			},
			{
				fase: "zonas",
				local: 2,
				visitante: 3,
				ronda: 1,
				kickoffUtc: "2026-02-01T22:00:00Z",
				resultado: [0, 0],
			},
			// Playoffs de ascenso: ronda 1 = cuartos, ida y vuelta, ambos jugados.
			{
				fase: "ascenso",
				local: 0,
				visitante: 2,
				ronda: 1,
				kickoffUtc: "2026-11-01T22:00:00Z",
				resultado: [1, 0],
				leg: 1,
				tieKey: "ascenso:a:b",
			},
			{
				fase: "ascenso",
				local: 2,
				visitante: 0,
				ronda: 1,
				kickoffUtc: "2026-11-08T22:00:00Z",
				resultado: [0, 0],
				leg: 2,
				tieKey: "ascenso:a:b",
			},
		],
	},
];

/** Ruta de una seccion de una division argentina. */
export function rutaDivisionAr(
	locale: "es" | "en",
	slug: string,
	...partes: (string | number)[]
): string {
	return [`/${locale}`, "ar", slug, ...partes].join("/");
}

/** Ruta de una seccion de una copa argentina: `rutaCopaAr("es", "copa-argentina", "llaves")`. */
export function rutaCopaAr(
	locale: "es" | "en",
	slug: string,
	...partes: (string | number)[]
): string {
	return [`/${locale}`, "ar", slug, ...partes].join("/");
}

/**
 * Equipos que lista el carrusel de /equipos: los 30 de la LPF y, con la Libertadores
 * `live`, los 40 clubes extranjeros (70 cartas, como en produccion).
 */
export const EQUIPOS_LISTADOS = LIBERTADORES_LIVE
	? [...EQUIPOS_TODOS, ...EQUIPOS_LIBERTADORES]
	: EQUIPOS_TODOS;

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

export type FaseSeed =
	| "apertura"
	| "apertura-playoffs"
	| "clausura"
	| "clausura-playoffs";

export interface PartidoSeed {
	/** Indices en EQUIPOS. */
	local: number;
	visitante: number;
	fase: FaseSeed;
	ronda: number;
	kickoffUtc: string;
	/** null = programado. */
	resultado: [number, number] | null;
	/** Goles y tarjetas (solo de partidos terminados). Sin la clave = sin detalle. */
	eventos?: EventoSeed[];
	/** Definicion por penales [local, visitante] (solo con resultado empatado). */
	penales?: [number, number];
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
		penales: [3, 2],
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

/**
 * Totales de temporadas cerradas para /promedios (`relegation_season_totals`),
 * [puntos, PJ] por anio. Con los resultados de 2026 de PARTIDOS dan, de mejor a
 * peor promedio: boca 103/60, lanus 76/60, san-lorenzo 34/33 (ascendido: sin
 * 2024), estudiantes 61/61 e independiente 60/60 (EMPATE exacto en 1,000) y
 * newells 50/61 (zona de descenso con by_promedio = 1). Godoy Cruz y San Martin
 * (SJ) ya no juegan en 2026: tienen totales pero no deben aparecer en la tabla.
 */
export const PROMEDIOS_TOTALES: Record<
	string,
	{ 2024?: [number, number]; 2025?: [number, number] }
> = {
	[EQUIPOS[0].slug]: { 2024: [45, 27], 2025: [55, 32] },
	[EQUIPOS[1].slug]: { 2024: [25, 27], 2025: [36, 32] },
	[EQUIPOS[2].slug]: { 2024: [24, 27], 2025: [33, 32] },
	[EQUIPOS[3].slug]: { 2024: [35, 27], 2025: [40, 32] },
	[EQUIPOS[4].slug]: { 2024: [20, 27], 2025: [28, 32] },
	[EQUIPOS[5].slug]: { 2025: [33, 32] },
	"godoy-cruz": { 2024: [30, 27], 2025: [20, 32] },
	"san-martin-san-juan": { 2024: [28, 27], 2025: [22, 32] },
};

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
	// Copa Libertadores (solo con la competencia publicada): grupos, fixture, ida y vuelta,
	// llaves y la ficha de un club extranjero. Pasan por humo y axe como el resto.
	...(LIBERTADORES_LIVE
		? [
				{
					nombre: "libertadores-inicio",
					ruta: rutaLib("es"),
					status: 200,
				},
				{
					nombre: "libertadores-inicio-en",
					ruta: rutaLib("en"),
					status: 200,
				},
				{
					nombre: "libertadores-tablas",
					ruta: rutaLib("es", "tablas"),
					status: 200,
				},
				{
					nombre: "libertadores-grupo-h-en",
					ruta: rutaLib("en", "tablas", "grupo-h"),
					status: 200,
				},
				{
					nombre: "libertadores-fixture",
					ruta: rutaLib("es", "fixture"),
					status: 200,
				},
				{
					nombre: "libertadores-octavos",
					ruta: rutaLib("es", "fixture", "eliminatorias", 1),
					status: 200,
				},
				{
					nombre: "libertadores-llaves",
					ruta: rutaLib("es", "llaves"),
					status: 200,
				},
				{
					nombre: "libertadores-equipo",
					ruta: "/es/equipos/flamengo",
					status: 200,
				},
			]
		: []),
	// Copas argentinas de eliminacion directa (sin grupos ni tablas), solo si estan live.
	...(COPAS_AR_LIVE
		? [
				{
					nombre: "copa-argentina-inicio",
					ruta: rutaCopaAr("es", "copa-argentina"),
					status: 200,
				},
				{
					nombre: "copa-argentina-llaves",
					ruta: rutaCopaAr("es", "copa-argentina", "llaves"),
					status: 200,
				},
				{
					nombre: "supercopa-llaves-en",
					ruta: rutaCopaAr("en", "supercopa-argentina", "llaves"),
					status: 200,
				},
				{
					nombre: "trofeo-inicio",
					ruta: rutaCopaAr("es", "trofeo-de-campeones"),
					status: 200,
				},
			]
		: []),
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
	{ nombre: "promedios-en", ruta: rutaComp("en", "promedios"), status: 200 },
	{
		nombre: "tablas-anual",
		ruta: rutaComp("es", "tablas", "anual"),
		status: 200,
	},
	{ nombre: "404", ruta: "/es/no-existe", status: 404 },
	{ nombre: "404-competencia", ruta: "/es/ar/nada/tablas", status: 404 },
];
