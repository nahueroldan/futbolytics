import { describe, expect, it } from "vitest";
import { matchStage } from "@/lib/analytics/matches";
import { matchTag } from "@/lib/labels";

const ES: Record<string, string> = {
	octavos: "Octavos",
	cuartos: "Cuartos",
	semifinal: "Semifinal",
	final: "Final",
	previa: "Fase previa {n}",
	leg1: "Ida",
	leg2: "Vuelta",
};
const tStage = (key: string, values?: Record<string, string | number>) =>
	(ES[key] ?? key).replace("{n}", String(values?.n ?? ""));
const tFix = (_key: string, values?: Record<string, string | number>) =>
	`Fecha ${values?.n}`;

describe("matchStage", () => {
	it("las fases de zonas (regular) no tienen instancia", () => {
		expect(matchStage("grupos", "regular", 3)).toBeNull();
		expect(matchStage("apertura", "regular", 1)).toBeNull();
	});
	it("los playoffs de la LPF usan la ronda: octavos a final", () => {
		expect(matchStage("apertura-playoffs", "playoff", 1)).toEqual({
			key: "octavos",
		});
		expect(matchStage("clausura-playoffs", "playoff", 4)).toEqual({
			key: "final",
		});
		expect(matchStage("clausura-playoffs", "playoff", 5)).toBeNull();
	});
	it("Libertadores: eliminatorias usa la ronda, la final es fase propia y las previas llevan su numero", () => {
		expect(matchStage("eliminatorias", "playoff", 1)).toEqual({
			key: "octavos",
		});
		expect(matchStage("eliminatorias", "playoff", 3)).toEqual({
			key: "semifinal",
		});
		// La final es la ronda 1 de su fase, no "octavos".
		expect(matchStage("final", "playoff", 1)).toEqual({ key: "final" });
		expect(matchStage("previa", "playoff", 2)).toEqual({ key: "previa", n: 2 });
	});
});

describe("matchTag", () => {
	const base = { phaseKind: "playoff", leg: null };
	it("fase de zonas: Fecha N, con o sin leg", () => {
		expect(
			matchTag(tStage, tFix, {
				phaseSlug: "grupos",
				phaseKind: "regular",
				round: 4,
			}),
		).toBe("Fecha 4");
	});
	it("la LPF (sin leg) queda igual que siempre", () => {
		expect(
			matchTag(tStage, tFix, {
				...base,
				phaseSlug: "clausura-playoffs",
				round: 2,
			}),
		).toBe("Cuartos");
	});
	it("ida y vuelta suma la pierna", () => {
		expect(
			matchTag(tStage, tFix, {
				...base,
				phaseSlug: "eliminatorias",
				round: 1,
				leg: 1,
			}),
		).toBe("Octavos · Ida");
		expect(
			matchTag(tStage, tFix, {
				...base,
				phaseSlug: "previa",
				round: 3,
				leg: 2,
			}),
		).toBe("Fase previa 3 · Vuelta");
	});
	it("la final es partido unico", () => {
		expect(
			matchTag(tStage, tFix, { ...base, phaseSlug: "final", round: 1 }),
		).toBe("Final");
	});
});
