import { describe, expect, it } from "vitest";
import {
	combineRelegation,
	computePromedios,
	formatPromedio,
	PromediosDataError,
	type SeasonTotals,
} from "@/lib/analytics/promedios";

const rules = { promedio_seasons: 3, by_promedio: 2 };

function t(
	teamId: string,
	seasonYear: number,
	points: number,
	played: number,
): SeasonTotals {
	return { teamId, seasonYear, points, played };
}

/** Equipo con 27+27+32 = 86 PJ. */
function full(teamId: string, p24: number, p25: number, p26: number) {
	return [
		t(teamId, 2024, p24, 27),
		t(teamId, 2025, p25, 27),
		t(teamId, 2026, p26, 32),
	];
}

describe("computePromedios", () => {
	it("suma la ventana 2024+2025+2026 y promedia sobre 86 PJ", () => {
		const rows = computePromedios(
			[...full("a", 30, 35, 40), ...full("b", 20, 25, 30)],
			rules,
			2026,
		);
		const a = rows[0];
		expect(a.teamId).toBe("a");
		expect(a.played).toBe(86);
		expect(a.points).toBe(105);
		expect(a.promedio).toBeCloseTo(105 / 86, 10);
		expect(a.seasons.map((s) => s.seasonYear)).toEqual([2024, 2025, 2026]);
		expect(a.ascendido).toBe(false);
		expect(rows[1].position).toBe(2);
	});

	it("ascendido con solo 2026: Estudiantes 14 pts en 31 PJ = 0,451 (truncado)", () => {
		const rows = computePromedios(
			[...full("a", 30, 35, 40), t("estudiantes", 2026, 14, 31)],
			rules,
			2026,
		);
		const e = rows.find((r) => r.teamId === "estudiantes");
		expect(e?.ascendido).toBe(true);
		expect(e?.played).toBe(31);
		expect(e?.seasons.map((s) => s.played)).toEqual([0, 0, 31]);
		// 14/31 = 0,4516...: truncado a 3 decimales es 0,451 (redondeado seria 0,452).
		expect(formatPromedio(e?.promedio ?? null)).toBe("0.451");
		expect(formatPromedio(e?.promedio ?? null, { separator: "," })).toBe(
			"0,451",
		);
	});

	it("ascendido con PJ parciales (2025 y 2026 pero no 2024)", () => {
		const rows = computePromedios(
			[...full("a", 30, 35, 40), t("b", 2025, 20, 14), t("b", 2026, 25, 32)],
			rules,
			2026,
		);
		const b = rows.find((r) => r.teamId === "b");
		expect(b?.ascendido).toBe(true);
		expect(b?.points).toBe(45);
		expect(b?.played).toBe(46);
	});

	it("PJ total 0: promedio null y al final, sin dividir por cero", () => {
		const rows = computePromedios(
			[t("z", 2026, 0, 0), ...full("a", 1, 1, 1)],
			rules,
			2026,
		);
		expect(rows.map((r) => r.teamId)).toEqual(["a", "z"]);
		expect(rows[1].promedio).toBeNull();
		expect(formatPromedio(null)).toBe("-");
	});

	it("empates exactos comparten posicion y se marcan tied", () => {
		const rows = computePromedios(
			[
				t("a", 2026, 30, 20),
				t("b", 2026, 15, 10), // 1.5 igual que a (sin error de flotante)
				t("c", 2026, 10, 20),
				t("d", 2026, 3, 20),
			],
			{ promedio_seasons: 1, by_promedio: 1 },
			2026,
		);
		const pos = Object.fromEntries(
			rows.map((r) => [r.teamId, [r.position, r.tied]]),
		);
		expect(pos.a).toEqual([1, true]);
		expect(pos.b).toEqual([1, true]);
		expect(pos.c).toEqual([3, false]);
		expect(pos.d).toEqual([4, false]);
	});

	it("marca la zona de descenso (los by_promedio peores)", () => {
		const rows = computePromedios(
			[
				t("a", 2026, 40, 30),
				t("b", 2026, 30, 30),
				t("c", 2026, 20, 30),
				t("d", 2026, 10, 30),
			],
			rules,
			2026,
		);
		expect(rows.filter((r) => r.inRelegationZone).map((r) => r.teamId)).toEqual(
			["c", "d"],
		);
		expect(rows.some((r) => r.relegationUndecided)).toBe(false);
	});

	it("empate que cruza el limite de la zona queda sin decidir", () => {
		const rows = computePromedios(
			[
				t("a", 2026, 40, 30),
				t("b", 2026, 20, 30),
				t("c", 2026, 20, 30),
				t("d", 2026, 10, 30),
			],
			rules,
			2026,
		);
		expect(
			rows
				.filter((r) => r.relegationUndecided)
				.map((r) => r.teamId)
				.sort(),
		).toEqual(["b", "c"]);
	});

	it("ignora temporadas fuera de la ventana (2027 descarta 2024)", () => {
		const data = full("a", 30, 35, 40);
		const r2026 = computePromedios(data, rules, 2026)[0];
		expect(r2026.played).toBe(86);
		const data2027 = [...data, t("a", 2027, 10, 10)];
		const r2027 = computePromedios(data2027, rules, 2027)[0];
		expect(r2027.seasons.map((s) => s.seasonYear)).toEqual([2025, 2026, 2027]);
		expect(r2027.played).toBe(27 + 32 + 10);
		expect(r2027.points).toBe(35 + 40 + 10);
	});

	it("temporada intermedia faltante: error claro", () => {
		expect(() =>
			computePromedios(
				[t("a", 2024, 30, 27), t("a", 2026, 40, 32)],
				rules,
				2026,
			),
		).toThrow(PromediosDataError);
		expect(() =>
			computePromedios(
				[t("a", 2024, 30, 27), t("a", 2026, 40, 32)],
				rules,
				2026,
			),
		).toThrow(/Falta la temporada 2025 de a/);
	});

	it("falta la temporada actual de un equipo con historial: error", () => {
		expect(() => computePromedios([t("a", 2024, 30, 27)], rules, 2026)).toThrow(
			/Falta la temporada 2025/,
		);
	});

	it("duplicados y valores invalidos: error", () => {
		expect(() =>
			computePromedios([t("a", 2026, 1, 1), t("a", 2026, 2, 2)], rules, 2026),
		).toThrow(/duplicada/);
		expect(() => computePromedios([t("a", 2026, -1, 1)], rules, 2026)).toThrow(
			PromediosDataError,
		);
		expect(() =>
			computePromedios([], { ...rules, promedio_seasons: 0 }, 2026),
		).toThrow(PromediosDataError);
	});
});

describe("formatPromedio (truncado, no redondeado)", () => {
	it("usa 3 decimales y punto sin depender del locale", () => {
		expect(formatPromedio(1)).toBe("1.000");
		expect(formatPromedio(105 / 86)).toBe("1.220");
		expect(formatPromedio(0.5, { separator: "," })).toBe("0,500");
		expect(formatPromedio(null, { empty: "—" })).toBe("—");
	});

	it("trunca los valores de borde: 0,4375 -> 0,437 y 0,8125 -> 0,812 (no 0,438 ni 0,813)", () => {
		expect(formatPromedio(0.4375, { separator: "," })).toBe("0,437");
		expect(formatPromedio(0.8125, { separator: "," })).toBe("0,812");
		expect(formatPromedio({ points: 7, played: 16 }, { separator: "," })).toBe(
			"0,437",
		);
		expect(formatPromedio({ points: 13, played: 16 }, { separator: "," })).toBe(
			"0,812",
		);
		// 0,9999... no sube a 1,000.
		expect(formatPromedio(0.9996)).toBe("0.999");
		expect(formatPromedio({ points: 3999, played: 4000 })).toBe("0.999");
	});

	it("un cociente exacto en milesimos no baja por error de flotante", () => {
		// 437/1000 en flotante es 0.43699999999999994: debe mostrarse 0.437.
		expect(437 / 1000).toBeLessThan(0.437 + 1e-15);
		expect(formatPromedio(437 / 1000)).toBe("0.437");
		expect(formatPromedio(0.29 * 1)).toBe("0.290");
		for (let played = 1; played <= 120; played++)
			for (let points = 0; points <= played * 3; points += 7)
				expect(formatPromedio(points / played)).toBe(
					formatPromedio({ points, played }),
				);
	});

	it("sin partidos o no finito: valor vacio", () => {
		expect(formatPromedio({ points: 0, played: 0 })).toBe("-");
		expect(formatPromedio(Number.NaN)).toBe("-");
	});

	it("el orden y los empates usan la comparacion exacta, no el texto truncado", () => {
		// 7/16 = 0,4375 y 437/1000 muestran "0,437" pero no son iguales.
		const rows = computePromedios(
			[t("x", 2026, 7, 16), t("y", 2026, 437, 1000)],
			{ promedio_seasons: 1, by_promedio: 1 },
			2026,
		);
		expect(rows.map((r) => r.teamId)).toEqual(["x", "y"]);
		expect(rows.every((r) => !r.tied)).toBe(true);
		expect(formatPromedio(rows[0].promedio)).toBe(
			formatPromedio(rows[1].promedio),
		);
	});
});

describe("combineRelegation (art. 93: el cupo pasa al siguiente de la tabla ANUAL)", () => {
	// Promedio (mejor a peor): a, b, c, d, e. Con by_promedio 1 baja "e".
	const rows = computePromedios(
		[
			t("a", 2026, 50, 30),
			t("b", 2026, 40, 30),
			t("c", 2026, 30, 30),
			t("d", 2026, 20, 30),
			t("e", 2026, 10, 30),
		],
		{ promedio_seasons: 1, by_promedio: 1 },
		2026,
	);
	const r = { by_promedio: 1, by_annual: 1 };
	const annual = (order: string[]) =>
		order.map((teamId, i) => ({ teamId, position: i + 1 }));

	it("el ultimo de la anual no es el ultimo del promedio: bajan dos equipos, cada uno por su via", () => {
		// Anual (mejor a peor): e, d, c, b, a -> el ultimo de la anual es "a".
		const out = combineRelegation(rows, annual(["e", "d", "c", "b", "a"]), r);
		expect(out.byPromedio).toEqual(["e"]);
		expect(out.byAnnual).toEqual(["a"]);
	});

	it("ultimo en ambas tablas: baja por promedio y el cupo anual pasa al SIGUIENTE de la anual", () => {
		// Anual (mejor a peor): a, b, c, d, e. Anual-ultimo e baja ya por promedio.
		const out = combineRelegation(rows, annual(["a", "b", "c", "d", "e"]), r);
		expect(out.byPromedio).toEqual(["e"]);
		expect(out.byAnnual).toEqual(["d"]);
		expect(out.promedioUndecided).toBe(false);
		expect(out.annualUndecided).toBe(false);
	});

	it("el cupo sigue a la tabla ANUAL, no al siguiente peor promedio", () => {
		// Anual (mejor a peor): a, d, c, b, e. Siguiente de la anual tras e = b; el siguiente peor promedio seria d.
		const out = combineRelegation(rows, annual(["a", "d", "c", "b", "e"]), r);
		expect(out.byPromedio).toEqual(["e"]);
		expect(out.byAnnual).toEqual(["b"]);
		expect(rows[3].teamId).toBe("d");
	});

	it("ignora de la anual a quien no esta entre los participantes", () => {
		const out = combineRelegation(
			rows,
			[
				...annual(["a", "b", "c", "d", "e"]),
				{ teamId: "fantasma", position: 9 },
			],
			r,
		);
		expect(out.byAnnual).toEqual(["d"]);
	});

	it("empate de posicion en el cupo anual: no se marca a nadie por esa via", () => {
		// e baja por promedio; entre los restantes c y d comparten el peor puesto (4).
		const out = combineRelegation(
			rows,
			[
				{ teamId: "a", position: 1 },
				{ teamId: "b", position: 2 },
				{ teamId: "c", position: 4 },
				{ teamId: "d", position: 4 },
				{ teamId: "e", position: 5 },
			],
			r,
		);
		expect(out.byPromedio).toEqual(["e"]);
		expect(out.byAnnual).toEqual([]);
		expect(out.annualUndecided).toBe(true);
	});

	it("empate exacto en el corte del promedio: no se decide ninguno de los dos cupos", () => {
		const tied = computePromedios(
			[t("a", 2026, 30, 30), t("b", 2026, 10, 30), t("c", 2026, 10, 30)],
			{ promedio_seasons: 1, by_promedio: 1 },
			2026,
		);
		const out = combineRelegation(tied, annual(["a", "b", "c"]), r);
		expect(out).toEqual({
			byPromedio: [],
			byAnnual: [],
			promedioUndecided: true,
			annualUndecided: true,
		});
	});

	it("sin cupo anual (by_annual 0) solo baja el del promedio", () => {
		const out = combineRelegation(rows, annual(["a", "b", "c", "d", "e"]), {
			by_promedio: 1,
			by_annual: 0,
		});
		expect(out.byPromedio).toEqual(["e"]);
		expect(out.byAnnual).toEqual([]);
	});
});
