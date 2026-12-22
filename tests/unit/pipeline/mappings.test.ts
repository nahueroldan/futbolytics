import { describe, expect, it } from "vitest";
import {
	loadTeamMappings,
	selectMappingFiles,
	TEAM_MAPPING_FILES,
	teamMappingsSchema,
} from "../../../scripts/seed-mappings";

describe("selectMappingFiles (--competition del seed)", () => {
	it("sin flag carga todos los archivos (db:seed)", () => {
		expect(selectMappingFiles([])).toEqual(TEAM_MAPPING_FILES);
	});
	it("con la competencia carga solo su archivo", () => {
		expect(selectMappingFiles(["--competition=conmebol/libertadores"])).toEqual(
			["db/seeds/team_mappings_conmebol.json"],
		);
		expect(selectMappingFiles(["--competition=ar/liga-profesional"])).toEqual([
			"db/seeds/team_mappings.json",
		]);
	});
	it("rechaza una competencia desconocida", () => {
		expect(() => selectMappingFiles(["--competition=zz/nada"])).toThrow(
			/--competition invalida/,
		);
	});
});

describe("db/seeds/team_mappings.json", () => {
	const { teams } = loadTeamMappings();
	it("tiene los 30 equipos con slug, short_code e id ESPN unicos", () => {
		expect(teams).toHaveLength(30);
		for (const key of ["slug", "shortCode", "espnId"] as const)
			expect(new Set(teams.map((t) => t[key])).size).toBe(30);
	});
	it("separa los homonimos conocidos", () => {
		const by = (slug: string) => teams.find((t) => t.slug === slug);
		expect(by("gimnasia-la-plata")?.espnId).toBe("9");
		expect(by("gimnasia-mendoza")?.espnId).toBe("11972");
		expect(by("central-cordoba-sde")?.espnId).toBe("11989");
		expect(by("rosario-central")?.espnId).toBe("17");
		expect(by("atletico-tucuman")?.espnId).toBe("9785");
	});

	it("los equipos historicos (promedios) no entran en los 30 vigentes y no repiten ids", () => {
		const { teams, historical } = loadTeamMappings();
		expect(historical.map((t) => t.slug)).toEqual([
			"godoy-cruz",
			"san-martin-san-juan",
		]);
		const all = [...teams, ...historical];
		for (const key of ["slug", "shortCode", "espnId"] as const)
			expect(new Set(all.map((t) => t[key])).size).toBe(all.length);
	});
});

describe("db/seeds/team_mappings_conmebol.json", () => {
	const lpf = loadTeamMappings();
	const conmebol = loadTeamMappings("db/seeds/team_mappings_conmebol.json");
	const all = [...lpf.teams, ...conmebol.teams];

	it("suma los 40 clubes no argentinos de la Libertadores 2026 sin pisar a la LPF", () => {
		expect(conmebol.teams).toHaveLength(40);
		expect(TEAM_MAPPING_FILES).toHaveLength(3);
		for (const key of ["slug", "shortCode", "espnId"] as const)
			expect(new Set(all.map((t) => t[key])).size, key).toBe(70);
	});

	it("declara el pais de cada club con ISO 3166-1 alfa-2 y todos existen en `countries`", () => {
		for (const t of conmebol.teams) {
			expect(t.countryCode, t.slug).toMatch(/^[A-Z]{2}$/);
			expect(t.countryCode, t.slug).not.toBe("AR");
			expect(
				conmebol.countries?.[t.countryCode as string],
				t.slug,
			).toBeTruthy();
		}
	});

	it("la LPF no declara pais (queda AR por defecto) y `null` se acepta como no verificado", () => {
		expect(lpf.teams.every((t) => t.countryCode === undefined)).toBe(true);
		const parsed = teamMappingsSchema.parse({
			teams: [
				{
					slug: "x",
					name: "X",
					shortCode: "XXX",
					espnId: "1",
					promiedosId: null,
					countryCode: null,
				},
			],
		});
		expect(parsed.teams[0].countryCode).toBeNull();
	});

	it("no usa promiedosId (la competencia solo usa ESPN)", () => {
		expect(conmebol.teams.every((t) => t.promiedosId === null)).toBe(true);
	});
});
