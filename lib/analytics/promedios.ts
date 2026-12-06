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
	 * define un partido de desempate en cancha neutral, no diferencia de gol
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

/** Promedio con 3 decimales, independiente de locale (separador decimal configurable). */
export function formatPromedio(
	value: number | null,
	options: { separator?: "." | ","; empty?: string } = {},
): string {
	const { separator = ".", empty = "-" } = options;
	if (value === null || !Number.isFinite(value)) return empty;
	const s = value.toFixed(3);
	return separator === "." ? s : s.replace(".", separator);
}

/**
 * Que hacer si un equipo cae por promedio Y por tabla anual.
 * PENDIENTE de verificar con el texto del art. 93.1 del reglamento: no hay
 * default; quien llama debe elegir explicitamente.
 *  - "next_by_promedio": el cupo por promedio pasa al siguiente peor promedio
 *    que no descienda por tabla anual.
 *  - "reduce_total": no se reemplaza; desciende un equipo menos.
 *  - "throw": se lanza un error si hay superposicion.
 */
export type OverlapPolicy = "next_by_promedio" | "reduce_total" | "throw";

export interface CombinedRelegation {
	relegated: { teamId: string; via: "promedio" | "annual" | "both" }[];
	/** Equipos que caian por ambas vias antes de aplicar la politica. */
	overlapTeamIds: string[];
	policy: OverlapPolicy;
	/** Siempre true hasta verificar el art. 93.1. */
	pendingVerification: true;
}

export function combineRelegation(
	promedios: readonly PromedioRow[],
	annualRelegatedTeamIds: readonly string[],
	rules: Pick<SeasonRules["relegation"], "by_promedio">,
	policy: OverlapPolicy,
): CombinedRelegation {
	const annual = new Set(annualRelegatedTeamIds);
	const byPromedio = promedios.filter((r) => r.inRelegationZone);
	const overlapTeamIds = byPromedio
		.filter((r) => annual.has(r.teamId))
		.map((r) => r.teamId);

	if (overlapTeamIds.length > 0 && policy === "throw") {
		throw new Error(
			`Equipos en ambas vias de descenso: ${overlapTeamIds.join(", ")}`,
		);
	}

	let promedioIds: string[];
	if (policy === "next_by_promedio") {
		// De peor a mejor, saltando a los que ya bajan por tabla anual.
		promedioIds = [...promedios]
			.reverse()
			.filter((r) => !annual.has(r.teamId))
			.slice(0, rules.by_promedio)
			.map((r) => r.teamId);
	} else {
		promedioIds = byPromedio.map((r) => r.teamId);
	}

	const promedioSet = new Set(promedioIds);
	const ids = new Set([...annual, ...promedioSet]);
	const relegated = [...ids].map((teamId) => ({
		teamId,
		via: (annual.has(teamId) && promedioSet.has(teamId)
			? "both"
			: annual.has(teamId)
				? "annual"
				: "promedio") as "promedio" | "annual" | "both",
	}));
	return {
		relegated,
		overlapTeamIds,
		policy,
		pendingVerification: true,
	};
}
