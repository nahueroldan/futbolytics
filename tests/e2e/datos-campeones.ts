import {
	EQUIPOS,
	type FaseSeed,
	type PartidoSeed,
	PROMEDIOS_TOTALES,
} from "./datos";

/**
 * Estado "temporada terminada" de la base de prueba (E2E_ESTADO=campeones), que
 * usa tests/e2e/inicio-campeones.spec.ts en su propia base y su propio servidor.
 * Mismos 6 equipos y zonas que `PARTIDOS` (A: 0-2, B: 3-5), pero con las dos fases
 * de zonas terminadas y los dos playoffs con la final decidida:
 *  - Campeon de Liga (tabla anual): EQUIPOS[0], gana todo lo suyo en zonas.
 *  - Campeon Apertura: EQUIPOS[4], final 2-2 y penales 5-4 contra EQUIPOS[1].
 *  - Campeon Clausura: EQUIPOS[0], final 1-0 contra EQUIPOS[2] (es tambien el de la Liga).
 */
export const CAMPEONES = {
	liga: EQUIPOS[0],
	apertura: { campeon: EQUIPOS[4], rival: EQUIPOS[1] },
	clausura: { campeon: EQUIPOS[0], rival: EQUIPOS[2] },
	/** Un equipo sin ningun banner (para el favorito "de otro equipo"). */
	ninguno: EQUIPOS[5],
} as const;

type Cruce = [local: number, visitante: number, resultado: [number, number]];

/** Fase de zonas: tres fechas por zona, todas terminadas (EQUIPOS[0] gana las tres). */
function zonas(fase: FaseSeed, mes: string): PartidoSeed[] {
	const fechas: Cruce[][] = [
		[
			[0, 1, [2, 0]],
			[3, 4, [1, 0]],
		],
		[
			[1, 2, [1, 1]],
			[4, 5, [2, 0]],
		],
		[
			[2, 0, [0, 1]],
			[5, 3, [0, 0]],
		],
	];
	return fechas.flatMap((cruces, i) =>
		cruces.map(([local, visitante, resultado], k) => ({
			local,
			visitante,
			fase,
			ronda: i + 1,
			kickoffUtc: `2026-${mes}-${String(10 + i * 7).padStart(2, "0")}T${18 + k * 2}:00:00.000Z`,
			resultado,
		})),
	);
}

/** Playoffs con semifinales (ronda 3) y final (ronda 4) terminadas. */
function playoffs(
	fase: FaseSeed,
	mes: string,
	semis: [Cruce, Cruce],
	final: Cruce,
	penales?: [number, number],
): PartidoSeed[] {
	const partido = (
		[local, visitante, resultado]: Cruce,
		ronda: number,
		dia: number,
		hora: number,
		extra: Partial<PartidoSeed> = {},
	): PartidoSeed => ({
		local,
		visitante,
		fase,
		ronda,
		kickoffUtc: `2026-${mes}-${String(dia).padStart(2, "0")}T${hora}:00:00.000Z`,
		resultado,
		...extra,
	});
	return [
		partido(semis[0], 3, 10, 18),
		partido(semis[1], 3, 10, 20),
		partido(final, 4, 20, 20, penales ? { penales } : {}),
	];
}

export const PARTIDOS_CAMPEONES: PartidoSeed[] = [
	...zonas("apertura", "02"),
	...playoffs(
		"apertura-playoffs",
		"04",
		[
			[4, 0, [1, 0]],
			[1, 3, [2, 0]],
		],
		[4, 1, [2, 2]],
		[5, 4],
	),
	...zonas("clausura", "07"),
	...playoffs(
		"clausura-playoffs",
		"10",
		[
			[0, 5, [3, 0]],
			[2, 4, [1, 0]],
		],
		[0, 2, [1, 0]],
	),
];

/**
 * Totales de promedios del estado cerrado (/promedios con la temporada terminada).
 * Como PROMEDIOS_TOTALES, pero EQUIPOS[5] (san-lorenzo) trae 2024 y 2025 muy malos: queda
 * ULTIMO EN AMBAS TABLAS (promedio 22/63 = 0,349 y ultimo de la anual con 2 pts, DG -4 y 0 GF).
 * Entonces baja por promedio y el segundo cupo (tabla anual) pasa al siguiente de la anual:
 * EQUIPOS[1] (estudiantes: 2 pts, DG -4 y 2 GF, quinto). Es el caso Estudiantes de Rio Cuarto
 * / Aldosivi de 2026.
 */
export const PROMEDIOS_TOTALES_CERRADA: typeof PROMEDIOS_TOTALES = {
	...PROMEDIOS_TOTALES,
	[EQUIPOS[5].slug]: { 2024: [10, 27], 2025: [10, 32] },
};
