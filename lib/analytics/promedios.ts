import type { SeasonRules } from "@/lib/analytics/rules";

/**
 * Tabla de promedios (descenso). Codigo PURO: sin DB ni UI.
 *
 * Promedio = puntos / PJ acumulados en las ultimas `promedio_seasons`
 * temporadas (la ventana termina en el año actual). Los totales por equipo y
 * temporada los provee quien llama.
 */

export interface SeasonTotals {
	teamId: string;
	seasonYear: number;
	points: number;
	played: number;
}

export type PromedioRelegationRules = Pick<
	SeasonRules["relegation"],
	"promedio_seasons" | "by_promedio"
> &
	Partial<SeasonRules["relegation"]>;

export interface PromedioSeasonCell {
	seasonYear: number;
	points: number;
	played: number;
}

export interface PromedioRow {
	teamId: string;
	/** Una celda por temporada de la ventana (orden ascendente). */
	seasons: PromedioSeasonCell[];
	points: number;
	played: number;
	/** points / played; null si no jugo ningun partido (no se divide por cero). */
	promedio: number | null;
	/**
	 * Posicion con ranking de competencia (1, 2, 2, 4). Los equipos con
	 * promedio exactamente igual comparten posicion y llevan `tied: true`.
	 */
	position: number;
	tied: boolean;
	/** Equipo sin historial al inicio de la ventana (cuenta solo lo que jugo). */
	ascendido: boolean;
	/** Esta entre los `by_promedio` peores. */
	inRelegationZone: boolean;
	/**
	 * El empate cruza el limite de la zona: no se puede decidir quien
	 * desciende solo con el promedio.
	 */
	relegationUndecided: boolean;
}

/** Datos inconsistentes (temporada intermedia faltante, duplicados, valores invalidos). */
export class PromediosDataError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "PromediosDataError";
	}
}

export interface PromediosOptions {
	/**
	 * Politica de empate en el promedio. Por ahora solo "flag": se comparte
	 * posicion y se marca `tied`, sin inventar un criterio. El reglamento
	 * define partidos de desempate (art. 26.2 del Reglamento de la LPF, que remite
	 * al art. 111 del Reglamento General AFA; verificado con fuentes secundarias)
	 * (`rules.relegation.tie` lo describe en texto libre; no se interpreta).
	 */
	tiePolicy?: "flag";
}

export function promedioWindow(
	currentYear: number,
	promedioSeasons: number,
): number[] {
	if (!Number.isInteger(promedioSeasons) || promedioSeasons < 1) {
		throw new PromediosDataError(
			`promedio_seasons invalido: ${promedioSeasons}`,
		);
	}
	return Array.from(
		{ length: promedioSeasons },
		(_, i) => currentYear - promedioSeasons + 1 + i,
	);
}

/** Compara promedios sin flotantes: a.p/a.pj vs b.p/b.pj. Mayor primero (<0). */
function compareAvg(
	a: { points: number; played: number },
	b: { points: number; played: number },
): number {
	if (a.played === 0 && b.played === 0) return 0;
	if (a.played === 0) return 1;
	if (b.played === 0) return -1;
	return b.points * a.played - a.points * b.played;
}

export function computePromedios(
	totals: readonly SeasonTotals[],
	rules: PromedioRelegationRules,
	currentYear: number,
	_options: PromediosOptions = {},
): PromedioRow[] {
	const years = promedioWindow(currentYear, rules.promedio_seasons);
	const first = years[0];
	const byTeam = new Map<string, Map<number, SeasonTotals>>();

	for (const t of totals) {
		if (
			!Number.isInteger(t.points) ||
			!Number.isInteger(t.played) ||
			t.points < 0 ||
			t.played < 0
		) {
			throw new PromediosDataError(
				`Totales invalidos para ${t.teamId} ${t.seasonYear}: ${t.points} pts, ${t.played} PJ`,
			);
		}
		if (t.seasonYear < first || t.seasonYear > currentYear) continue;
		const seasons = byTeam.get(t.teamId) ?? new Map<number, SeasonTotals>();
		if (seasons.has(t.seasonYear)) {
			throw new PromediosDataError(
				`Temporada duplicada para ${t.teamId}: ${t.seasonYear}`,
			);
		}
		seasons.set(t.seasonYear, t);
		byTeam.set(t.teamId, seasons);
	}

	const rows = [...byTeam.entries()].map(([teamId, seasons]) => {
		const firstYear = years.find((y) => seasons.has(y)) as number;
		const cells: PromedioSeasonCell[] = years.map((seasonYear) => {
			const s = seasons.get(seasonYear);
			if (!s && seasonYear > firstYear) {
				throw new PromediosDataError(
					`Falta la temporada ${seasonYear} de ${teamId} (tiene ${firstYear}); no se asume 0/0 en una temporada intermedia`,
				);
			}
			return {
				seasonYear,
				points: s?.points ?? 0,
				played: s?.played ?? 0,
			};
		});
		const points = cells.reduce((n, c) => n + c.points, 0);
		const played = cells.reduce((n, c) => n + c.played, 0);
		return {
			teamId,
			cells,
			points,
			played,
			ascendido: firstYear > first,
		};
	});

	// Orden: mejor promedio primero; sin PJ al final; empates por teamId solo
	// para que el resultado sea determinista (no es un criterio de desempate).
	rows.sort((a, b) => compareAvg(a, b) || a.teamId.localeCompare(b.teamId));

	const n = rows.length;
	const zoneSize = Math.min(rules.by_promedio, n);
	const result: PromedioRow[] = [];
	let position = 0;
	for (let i = 0; i < n; i++) {
		const r = rows[i];
		if (i === 0 || compareAvg(rows[i - 1], r) !== 0) position = i + 1;
		const tied =
			(i > 0 && compareAvg(rows[i - 1], r) === 0) ||
			(i < n - 1 && compareAvg(r, rows[i + 1]) === 0);
		result.push({
			teamId: r.teamId,
			seasons: r.cells,
			points: r.points,
			played: r.played,
			promedio: r.played === 0 ? null : r.points / r.played,
			position,
			tied,
			ascendido: r.ascendido,
			inRelegationZone: false,
			relegationUndecided: false,
		});
	}

	// Zona: los `zoneSize` ultimos. Si el empate cruza el limite, los que
	// comparten promedio con el ultimo "adentro" y el primero "afuera" quedan
	// marcados como indecisos.
	if (zoneSize > 0) {
		const cut = n - zoneSize;
		for (let i = cut; i < n; i++) result[i].inRelegationZone = true;
		if (cut > 0 && compareAvg(rows[cut - 1], rows[cut]) === 0) {
			for (let i = 0; i < n; i++) {
				// Mismo grupo empatado que cruza el limite.
				if (compareAvg(rows[i], rows[cut]) === 0) {
					result[i].relegationUndecided = true;
				}
			}
		}
	}
	return result;
}

/**
 * Promedio TRUNCADO (no redondeado) a 3 decimales, independiente de locale
 * (separador decimal configurable). Decision a confirmar por el dueño: la prensa
 * y Wikipedia publican los promedios truncados (Estudiantes de Río Cuarto 0,437
 * y Aldosivi 0,812; redondeados serian 0,438 y 0,813), asi que mostramos lo mismo.
 * Solo afecta lo que se muestra: el orden y los empates usan la comparacion exacta
 * (producto cruzado, `compareAvg`), nunca este texto.
 *
 * Acepta el promedio como numero o como `{ points, played }`. La segunda forma es
 * exacta (division entera, sin flotantes); la primera suma 1e-9 antes de truncar para
 * que un cociente como 437/1000 (0.43699999...) no baje un milesimo por error
 * (con PJ acotados la distancia real a un limite es de ~1e-6, mucho mayor).
 */
export function formatPromedio(
	value: number | { points: number; played: number } | null,
	options: { separator?: "." | ","; empty?: string } = {},
): string {
	const { separator = ".", empty = "-" } = options;
	if (value === null) return empty;
	let milli: number;
	if (typeof value === "number") {
		if (!Number.isFinite(value)) return empty;
		milli = Math.floor(value * 1000 + 1e-9);
	} else {
		if (value.played <= 0) return empty;
		milli = Math.floor((value.points * 1000) / value.played);
	}
	const int = Math.floor(milli / 1000);
	const frac = String(milli % 1000).padStart(3, "0");
	return `${int}${separator}${frac}`;
}

/** Posicion de un equipo en la tabla anual (1 = mejor; empates comparten posicion). */
export interface AnnualPosition {
	teamId: string;
	position: number;
}

export interface ClosedRelegation {
	/** Descendidos por promedio (vacio si el empate en el corte no esta resuelto). */
	byPromedio: string[];
	/** Descendidos por tabla anual (vacio si no se puede decidir). */
	byAnnual: string[];
	/** Empate exacto en el corte del promedio: hace falta el partido de desempate. */
	promedioUndecided: boolean;
	/** El cupo de la tabla anual cae en un empate de posicion (o depende de uno del promedio). */
	annualUndecided: boolean;
}

/**
 * Descensos de una temporada cerrada. Regla verificada con fuentes secundarias
 * (art. 93 del Reglamento General AFA; verificacion contra el PDF oficial pendiente):
 * los `by_promedio` peores promedios bajan por promedio; los `by_annual` cupos de la
 * tabla anual son de los peores de la anual QUE NO HAYAN BAJADO YA por promedio. Si el
 * ultimo de la anual ya baja por promedio, el cupo pasa al siguiente con menos puntos
 * en la tabla ANUAL (no al siguiente peor promedio). Solo cuentan los equipos de
 * `promedios` (los participantes de la temporada).
 *
 * No se inventa un desempate: si el corte del promedio o el cupo anual caen en un
 * empate de posicion, no se marca a nadie por ese cupo (`*Undecided`).
 */
export function combineRelegation(
	promedios: readonly PromedioRow[],
	annual: readonly AnnualPosition[],
	rules: Pick<SeasonRules["relegation"], "by_promedio" | "by_annual">,
): ClosedRelegation {
	if (promedios.some((r) => r.relegationUndecided)) {
		return {
			byPromedio: [],
			byAnnual: [],
			promedioUndecided: true,
			annualUndecided: rules.by_annual > 0,
		};
	}
	const byPromedio = promedios
		.filter((r) => r.inRelegationZone)
		.map((r) => r.teamId);
	const skip = new Set(byPromedio);
	const participants = new Set(promedios.map((r) => r.teamId));
	// Peor primero; a igual posicion, por teamId solo para ser determinista.
	const candidates = annual
		.filter((a) => participants.has(a.teamId) && !skip.has(a.teamId))
		.sort(
			(a, b) => b.position - a.position || a.teamId.localeCompare(b.teamId),
		);
	const picked = candidates.slice(0, rules.by_annual);
	const next = candidates[picked.length];
	const annualUndecided =
		picked.length > 0 &&
		next !== undefined &&
		next.position === picked[picked.length - 1].position;
	return {
		byPromedio,
		byAnnual: annualUndecided ? [] : picked.map((c) => c.teamId),
		promedioUndecided: false,
		annualUndecided,
	};
}
