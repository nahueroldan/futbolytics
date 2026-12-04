import { describe, expect, it } from "vitest";
import { parseSeasonRules, seasonRulesSchema } from "@/lib/analytics/rules";

// FIXTURE DE TEST: valores inventados para validar la forma del schema.
// NO son el reglamento real de ninguna temporada.
const TEST_FIXTURE_RULES = {
	points: { win: 3, draw: 1 },
	tiebreak: ["test_criterion_a", "test_criterion_b"],
	relegation: {
		promedio_seasons: 3,
		by_promedio: 1,
		by_annual: 1,
		overlap: "test_overlap_policy",
		tie: "test_tie_policy",
	},
	playoffs: { per_group: 8 },
};

describe("seasonRulesSchema", () => {
	it("acepta un fixture de test bien formado", () => {
		expect(parseSeasonRules(TEST_FIXTURE_RULES)).toEqual(TEST_FIXTURE_RULES);
	});

	it("rechaza tiebreak vacio", () => {
		const r = seasonRulesSchema.safeParse({
			...TEST_FIXTURE_RULES,
			tiebreak: [],
		});
		expect(r.success).toBe(false);
	});

	it("rechaza puntos negativos", () => {
		const r = seasonRulesSchema.safeParse({
			...TEST_FIXTURE_RULES,
			points: { win: -1, draw: 1 },
		});
		expect(r.success).toBe(false);
	});

	it("segun el perfil, descenso y playoffs pueden ser opcionales", () => {
		const { relegation: _r, playoffs: _p, ...rest } = TEST_FIXTURE_RULES;
		expect(
			parseSeasonRules(rest, { relegation: false, playoffs: false }),
		).toEqual(rest);
		expect(() =>
			parseSeasonRules(rest, { relegation: true, playoffs: false }),
		).toThrow();
	});

	it("rechaza campos faltantes", () => {
		const { playoffs: _omit, ...rest } = TEST_FIXTURE_RULES;
		expect(seasonRulesSchema.safeParse(rest).success).toBe(false);
	});
});
