import { describe, expect, it } from "vitest";
import { formatPromedio } from "@/lib/analytics/promedios";
import {
	buildPromediosTable,
	DEFAULT_PROMEDIO_SEASONS,
	type PromediosInput,
	type PromedioTeam,
} from "@/lib/analytics/promedios-table";

const team = (id: string): PromedioTeam => ({
	id,
	name: id.toUpperCase(),
	slug: id,
	shortCode: null,
});
const TEAMS = ["a", "b", "c", "d", "gc"].map(team);

const rules = {
	points: { win: 3, draw: 1 },
	tiebreak: ["x"],
	relegation: {
		promedio_seasons: 3,
		by_promedio: 1,
		by_annual: 1,
		overlap: "x",
		tie: "x",
	},
};

function input(over: Partial<PromediosInput> = {}): PromediosInput {
	return {
		seasonYear: 2026,
		rules,
		rulesInfo: {
			byPromedio: 1,
			byAnnual: 1,
			sourceUrl: "https://example.com",
			verifiedAt: null,
		},
		closedTotals: [
			{ teamId: "a", seasonYear: 2024, points: 50, played: 27 },
			{ teamId: "a", seasonYear: 2025, points: 60, played: 32 },
			{ teamId: "b", seasonYear: 2024, points: 40, played: 27 },
			{ teamId: "b", seasonYear: 2025, points: 40, played: 32 },
			// "d" ascendio: sin 2024.
			{ teamId: "d", seasonYear: 2025, points: 30, played: 32 },
			// Godoy Cruz ya no juega: no entra.
			{ teamId: "gc", seasonYear: 2024, points: 5, played: 27 },
			{ teamId: "gc", seasonYear: 2025, points: 5, played: 32 },
			{ teamId: "c", seasonYear: 2024, points: 35, played: 27 },
			{ teamId: "c", seasonYear: 2025, points: 35, played: 32 },
		],
		currentTotals: [
			{ teamId: "a", points: 30, played: 15 },
			{ teamId: "b", points: 20, played: 15 },
			{ teamId: "c", points: 25, played: 15 },
			{ teamId: "d", points: 10, played: 15 },
		],
		participantIds: ["a", "b", "c", "d"],
		teams: TEAMS,
		...over,
	};
}

describe("buildPromediosTable", () => {
	it("ordena por promedio, deja afuera a quien no juega la temporada y marca el descenso", () => {
		const data = buildPromediosTable(input());
		expect(data.status).toBe("ok");
		if (data.status !== "ok") return;
		expect(data.years).toEqual([2024, 2025, 2026]);
		expect(data.rows.map((r) => r.team.slug)).toEqual(["a", "b", "c", "d"]);
		expect(data.rows.map((r) => r.position)).toEqual([1, 2, 3, 4]);
		// a: (50+60+30)/(27+32+15)
		expect(data.rows[0].points).toBe(140);
		expect(data.rows[0].played).toBe(74);
		expect(data.rows[0].promedio).toBeCloseTo(140 / 74, 10);
		expect(data.rows.find((r) => r.team.slug === "gc")).toBeUndefined();
		// d: ascendido, solo cuenta 2025 y 2026.
		const d = data.rows[3];
		expect(d.ascendido).toBe(true);
		expect(d.seasons[0]).toEqual({ seasonYear: 2024, points: 0, played: 0 });
		expect(d.inRelegationZone).toBe(true);
		expect(data.rows.filter((r) => r.inRelegationZone)).toHaveLength(1);
		expect(data.undecided).toBe(false);
	});

	it("un participante sin fila en la temporada actual cuenta 0/0 y no rompe", () => {
		const data = buildPromediosTable(
			input({ currentTotals: [{ teamId: "a", points: 3, played: 1 }] }),
		);
		expect(data.status).toBe("ok");
		if (data.status !== "ok") return;
		const b = data.rows.find((r) => r.team.slug === "b");
		expect(b?.seasons[2]).toEqual({ seasonYear: 2026, points: 0, played: 0 });
	});

	it("un participante sin un solo partido en la ventana no entra en la tabla", () => {
		const data = buildPromediosTable(
			input({
				participantIds: ["a", "b", "c", "d", "e"],
				teams: [...TEAMS, team("e")],
			}),
		);
		if (data.status !== "ok") throw new Error("esperaba ok");
		expect(data.rows.map((r) => r.team.slug)).not.toContain("e");
		expect(data.rows).toHaveLength(4);
	});

	it("empate exacto: misma posicion y tied; si cruza el limite, undecided", () => {
		// b y c con el mismo promedio y los dos peores, con by_promedio = 1.
		const data = buildPromediosTable(
			input({
				closedTotals: [
					{ teamId: "a", seasonYear: 2024, points: 60, played: 30 },
					{ teamId: "a", seasonYear: 2025, points: 60, played: 30 },
					{ teamId: "b", seasonYear: 2024, points: 30, played: 30 },
					{ teamId: "b", seasonYear: 2025, points: 30, played: 30 },
					{ teamId: "c", seasonYear: 2024, points: 30, played: 30 },
					{ teamId: "c", seasonYear: 2025, points: 30, played: 30 },
					{ teamId: "d", seasonYear: 2024, points: 45, played: 30 },
					{ teamId: "d", seasonYear: 2025, points: 45, played: 30 },
				],
				currentTotals: ["a", "b", "c", "d"].map((teamId) => ({
					teamId,
					points: teamId === "a" ? 30 : teamId === "d" ? 20 : 15,
					played: 15,
				})),
			}),
		);
		if (data.status !== "ok") throw new Error("esperaba ok");
		const tied = data.rows.filter((r) => r.tied);
		expect(tied.map((r) => r.team.slug).sort()).toEqual(["b", "c"]);
		expect(new Set(tied.map((r) => r.position)).size).toBe(1);
		expect(data.undecided).toBe(true);
	});

	it("sin reglamento: ventana de 3 temporadas y sin zona de descenso", () => {
		const data = buildPromediosTable(input({ rules: null, rulesInfo: null }));
		if (data.status !== "ok") throw new Error("esperaba ok");
		expect(data.years).toHaveLength(DEFAULT_PROMEDIO_SEASONS);
		expect(data.rules).toBeNull();
		expect(data.rows.some((r) => r.inRelegationZone)).toBe(false);
	});

	it("la ventana sale del reglamento (2 temporadas ignora 2024)", () => {
		const two = {
			...rules,
			relegation: { ...rules.relegation, promedio_seasons: 2 },
		};
		const data = buildPromediosTable(input({ rules: two }));
		if (data.status !== "ok") throw new Error("esperaba ok");
		expect(data.years).toEqual([2025, 2026]);
		expect(data.rows[0].played).toBe(32 + 15);
	});

	it("falta una temporada cerrada: incomplete con el anio, no explota", () => {
		const data = buildPromediosTable(
			input({
				closedTotals: input().closedTotals.filter((t) => t.seasonYear !== 2024),
			}),
		);
		expect(data).toMatchObject({ status: "incomplete", missingYears: [2024] });
	});

	it("una temporada intermedia faltante de un equipo es incomplete sin anios", () => {
		const data = buildPromediosTable(
			input({
				closedTotals: input().closedTotals.filter(
					(t) => !(t.teamId === "b" && t.seasonYear === 2025),
				),
			}),
		);
		expect(data).toMatchObject({ status: "incomplete", missingYears: [] });
	});

	it("sin equipos en la temporada: empty", () => {
		expect(
			buildPromediosTable(input({ participantIds: [], currentTotals: [] })),
		).toEqual({ status: "empty" });
	});

	it("el resultado es JSON plano (se guarda en el cache de datos)", () => {
		const data = buildPromediosTable(input());
		expect(JSON.parse(JSON.stringify(data))).toEqual(data);
	});
});

describe("formato del promedio en la tabla", () => {
	it("3 decimales con coma en es y punto en en; sin partidos, raya", () => {
		expect(formatPromedio(140 / 74, { separator: "," })).toBe("1,892");
		expect(formatPromedio(140 / 74, { separator: "." })).toBe("1.892");
		expect(formatPromedio(1, { separator: "," })).toBe("1,000");
		expect(formatPromedio(null)).toBe("-");
	});
});
