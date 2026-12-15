import { PARTIDOS, type PartidoSeed } from "./datos";

/**
 * Plantel y alineaciones de la base de prueba E2E (ficha de equipo). Boca
 * (EQUIPOS[0]) tiene plantel y dos alineaciones (4-4-2 y la ultima, 4-2-3-1);
 * Lanus (EQUIPOS[3]) tiene plantel y una alineacion 3-5-2; el resto no tiene
 * nada cargado (estado vacio), salvo EQUIPOS[2] (47 jugadores) y EQUIPOS[4] (11), sin alineaciones. Los jugadores 0-10 de cada plantel son los
 * titulares; el resto, suplentes o sin partidos (sin stats).
 */

export type GrupoPosicion = "GK" | "DEF" | "MID" | "FWD";

export interface JugadorSeed {
	nombre: string;
	/** Nombre corto de la fuente (`B. Jugador1`). */
	corto: string;
	grupo: GrupoPosicion;
	dorsal: number;
	nacimiento: string | null;
	altura: number | null;
	peso: number | null;
}

/** Fabrica un plantel de prueba: nombres distintos por equipo para poder buscarlos. */
function plantel(prefijo: string, grupos: GrupoPosicion[]): JugadorSeed[] {
	return grupos.map((grupo, i) => ({
		nombre: `${prefijo} Jugador${i + 1}`,
		corto: `${prefijo[0]}. Jugador${i + 1}`,
		grupo,
		dorsal: i + 1,
		// El 7.o no tiene fecha de nacimiento y el 8.o ni altura ni peso (datos faltantes).
		nacimiento: i === 6 ? null : `${1990 + (i % 12)}-0${1 + (i % 9)}-1${i % 9}`,
		altura: i === 7 ? null : 168 + ((i * 3) % 25),
		peso: i === 7 ? null : 66 + ((i * 2) % 20),
	}));
}

/** Planteles por indice de EQUIPOS. Los equipos sin entrada no tienen plantel cargado. */
export const PLANTELES: Record<number, JugadorSeed[]> = {
	0: plantel("Boca", [
		"GK",
		"DEF",
		"DEF",
		"DEF",
		"DEF",
		"MID",
		"MID",
		"MID",
		"MID",
		"MID",
		"FWD",
		"DEF",
		"MID",
		"FWD",
		"GK",
		"FWD",
	]),
	3: plantel("Lanus", [
		"GK",
		"DEF",
		"DEF",
		"DEF",
		"MID",
		"MID",
		"MID",
		"MID",
		"MID",
		"FWD",
		"FWD",
		"DEF",
		"MID",
		"FWD",
	]),
	// Plantel grande (47, como un club de Primera con juveniles): sirve para medir el
	// alto de la ficha en movil. Sin alineaciones: todos sin stats.
	2: plantel("Indep", [
		...Array<GrupoPosicion>(4).fill("GK"),
		...Array<GrupoPosicion>(15).fill("DEF"),
		...Array<GrupoPosicion>(16).fill("MID"),
		...Array<GrupoPosicion>(12).fill("FWD"),
	]),
	// Plantel chico (11): en movil los grupos arrancan abiertos (<= 12 en total).
	4: plantel("Newells", [
		"GK",
		"DEF",
		"DEF",
		"DEF",
		"DEF",
		"MID",
		"MID",
		"MID",
		"FWD",
		"FWD",
		"FWD",
	]),
};

export interface TitularSeed {
	/** Indice en el plantel del equipo. */
	jugador: number;
	/**
	 * formation_place 1..11 con la numeracion REAL de ESPN: no va fila por fila,
	 * es la plantilla fija de cada formacion (4-2-3-1: defensa 2, 3, 5, 6; doble
	 * pivote 4 y 8; linea de tres 7, 10, 11; punta 9; verificado el 2026-12-14
	 * con el evento 401938808, ver AGENTS.md).
	 */
	lugar: number;
	/** Codigo fino de ESPN. */
	codigo: string;
	goles?: number;
	asistencias?: number;
	amarillas?: number;
	rojas?: number;
	/** Minuto en que salio (si no, jugo 90). */
	salioMin?: number;
	atajadas?: number;
	remates?: number;
}

export interface SuplenteSeed {
	jugador: number;
	/** Codigo fino de ESPN (SUB si no se conoce). */
	codigo: string;
	entroMin: number;
	goles?: number;
	amarillas?: number;
}

export interface AlineacionSeed {
	/** Indice en EQUIPOS. */
	equipo: number;
	/** Indice en PARTIDOS (terminado). */
	partido: number;
	formacion: string;
	titulares: TitularSeed[];
	suplentes: SuplenteSeed[];
}

const idx = (local: number, visitante: number, fase: PartidoSeed["fase"]) => {
	const i = PARTIDOS.findIndex(
		(p) => p.local === local && p.visitante === visitante && p.fase === fase,
	);
	if (i < 0)
		throw new Error(`partido ${local}-${visitante} ${fase} inexistente`);
	return i;
};

export const ALINEACIONES: AlineacionSeed[] = [
	// Boca, 1.a fecha de zona con 4-4-2: da PJ 2 a los que repiten.
	{
		equipo: 0,
		partido: idx(0, 1, "apertura"),
		formacion: "4-4-2",
		titulares: [
			{ jugador: 0, lugar: 1, codigo: "G", atajadas: 3 },
			{ jugador: 1, lugar: 2, codigo: "RB" },
			{ jugador: 2, lugar: 5, codigo: "CD-R" },
			{ jugador: 3, lugar: 6, codigo: "CD-L", amarillas: 1 },
			{ jugador: 4, lugar: 3, codigo: "LB" },
			{ jugador: 5, lugar: 7, codigo: "RM" },
			{ jugador: 6, lugar: 4, codigo: "CM-R" },
			{ jugador: 7, lugar: 8, codigo: "CM-L" },
			{ jugador: 8, lugar: 11, codigo: "LM", asistencias: 1 },
			{ jugador: 9, lugar: 10, codigo: "CF-R", goles: 1, remates: 3 },
			{ jugador: 10, lugar: 9, codigo: "CF-L", goles: 1, salioMin: 70 },
		],
		suplentes: [{ jugador: 13, codigo: "SUB", entroMin: 70 }],
	},
	// Boca, ultimo partido terminado (playoffs) con 4-2-3-1: es el que muestra la ficha.
	{
		equipo: 0,
		partido: idx(0, 5, "apertura-playoffs"),
		formacion: "4-2-3-1",
		titulares: [
			{ jugador: 0, lugar: 1, codigo: "G", atajadas: 4 },
			{ jugador: 1, lugar: 2, codigo: "RB" },
			{ jugador: 2, lugar: 5, codigo: "CD-R", amarillas: 1 },
			{ jugador: 3, lugar: 6, codigo: "CD-L" },
			{ jugador: 4, lugar: 3, codigo: "LB", salioMin: 80 },
			// ESPN rotula el doble pivote del 4-2-3-1 como LM (4) y RM (8).
			{ jugador: 5, lugar: 4, codigo: "LM" },
			{ jugador: 6, lugar: 8, codigo: "RM" },
			{ jugador: 7, lugar: 7, codigo: "AM-R", asistencias: 1 },
			{ jugador: 8, lugar: 10, codigo: "AM", goles: 1 },
			{ jugador: 9, lugar: 11, codigo: "AM-L", rojas: 1, salioMin: 55 },
			{ jugador: 10, lugar: 9, codigo: "F", goles: 1, remates: 4 },
		],
		suplentes: [
			{ jugador: 11, codigo: "SUB", entroMin: 55 },
			{ jugador: 12, codigo: "SUB", entroMin: 80, amarillas: 1 },
		],
	},
	// Lanus, ultimo partido terminado (playoffs, de visitante) con 3-5-2.
	{
		equipo: 3,
		partido: idx(2, 3, "apertura-playoffs"),
		formacion: "3-5-2",
		titulares: [
			{ jugador: 0, lugar: 1, codigo: "G", atajadas: 5 },
			// Numeracion del 3-5-2 NO observada en ESPN: se mezcla a proposito (no va fila
			// por fila) para probar que la fila sale del codigo fino y los conteos.
			{ jugador: 1, lugar: 6, codigo: "CD-R" },
			{ jugador: 2, lugar: 5, codigo: "CD" },
			{ jugador: 3, lugar: 4, codigo: "CD-L" },
			{ jugador: 4, lugar: 2, codigo: "RM" },
			{ jugador: 5, lugar: 8, codigo: "CM-R" },
			{ jugador: 6, lugar: 10, codigo: "DM" },
			{ jugador: 7, lugar: 7, codigo: "CM-L" },
			{ jugador: 8, lugar: 3, codigo: "LM", asistencias: 1 },
			{ jugador: 9, lugar: 9, codigo: "CF-R", goles: 1 },
			{ jugador: 10, lugar: 11, codigo: "CF-L" },
		],
		suplentes: [{ jugador: 12, codigo: "SUB", entroMin: 65 }],
	},
];
