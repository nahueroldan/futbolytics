import { describe, expect, it } from "vitest";
import { loadTeamMappings } from "../../../scripts/seed-mappings";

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
