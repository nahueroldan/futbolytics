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

	it("ascendido con solo 2026: Estudiantes 14 pts en 31 PJ = 0,452", () => {
		const rows = computePromedios(
			[...full("a", 30, 35, 40), t("estudiantes", 2026, 14, 31)],
			rules,
			2026,
		);
		const e = rows.find((r) => r.teamId === "estudiantes");
		expect(e?.ascendido).toBe(true);
		expect(e?.played).toBe(31);
		expect(e?.seasons.map((s) => s.played)).toEqual([0, 0, 31]);
		expect(formatPromedio(e?.promedio ?? null)).toBe("0.452");
		expect(formatPromedio(e?.promedio ?? null, { separator: "," })).toBe(
			"0,452",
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

describe("formatPromedio", () => {
	it("usa 3 decimales y punto sin depender del locale", () => {
		expect(formatPromedio(1)).toBe("1.000");
		expect(formatPromedio(105 / 86)).toBe("1.221");
		expect(formatPromedio(0.5, { separator: "," })).toBe("0,500");
		expect(formatPromedio(null, { empty: "—" })).toBe("—");
	});
});

describe("combineRelegation (PENDIENTE art. 93.1)", () => {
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
	const r = { by_promedio: 2 };

	it("sin superposicion: union de ambas vias", () => {
		const out = combineRelegation(rows, ["a"], r, "reduce_total");
		expect(out.relegated.map((x) => [x.teamId, x.via]).sort()).toEqual([
			["a", "annual"],
			["c", "promedio"],
			["d", "promedio"],
		]);
		expect(out.pendingVerification).toBe(true);
	});

	it("reduce_total: el doble descenso no se reemplaza", () => {
		const out = combineRelegation(rows, ["d"], r, "reduce_total");
		expect(out.overlapTeamIds).toEqual(["d"]);
		expect(out.relegated.map((x) => x.teamId).sort()).toEqual(["c", "d"]);
		expect(out.relegated.find((x) => x.teamId === "d")?.via).toBe("both");
	});

	it("next_by_promedio: el cupo pasa al siguiente peor promedio", () => {
		const out = combineRelegation(rows, ["d"], r, "next_by_promedio");
		expect(out.relegated.map((x) => x.teamId).sort()).toEqual(["b", "c", "d"]);
	});

	it("throw: error si hay superposicion, nada si no la hay", () => {
		expect(() => combineRelegation(rows, ["d"], r, "throw")).toThrow(
			/ambas vias/,
		);
		expect(() => combineRelegation(rows, ["a"], r, "throw")).not.toThrow();
	});
});
