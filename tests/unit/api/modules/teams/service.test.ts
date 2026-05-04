import { describe, expect, it } from "vitest";
import { mapTeam } from "@/api/modules/teams/service";
import type { Team } from "@/lib/types";

describe("mapTeam service", () => {
	it("maps team with all fields correctly", () => {
		const team: Team = {
			id: "team-1",
			slug: "fc-barcelona",
			name: "FC Barcelona",
			short_code: "BAR",
			country_code: "ES",
			founded_year: 1899,
			stadium_name: "Camp Nou",
			stadium_capacity: 99354,
			logo_url: "https://example.com/barca.png",
			created_at: "2024-01-01T00:00:00Z",
			updated_at: "2024-06-15T12:30:00Z",
		};

		const result = mapTeam(team);

		expect(result).toEqual({
			id: "team-1",
			slug: "fc-barcelona",
			name: "FC Barcelona",
			short_code: "BAR",
			country_code: "ES",
			founded_year: 1899,
			stadium_name: "Camp Nou",
			stadium_capacity: 99354,
			logo_url: "https://example.com/barca.png",
			created_at: "2024-01-01T00:00:00Z",
			updated_at: "2024-06-15T12:30:00Z",
		});
	});

	it("handles missing optional fields gracefully", () => {
		const team: Team = {
			id: "team-2",
			slug: "new-club",
			name: null,
			short_code: "NEW",
			country_code: "FR",
			founded_year: null,
			stadium_name: null,
			stadium_capacity: null,
			logo_url: null,
			created_at: "2024-01-01T00:00:00Z",
			updated_at: "2024-01-01T00:00:00Z",
		};

		const result = mapTeam(team);

		expect(result).toEqual({
			id: "team-2",
			slug: "new-club",
			name: "new-club",
			short_code: "NEW",
			country_code: "FR",
			founded_year: null,
			stadium_name: null,
			stadium_capacity: null,
			logo_url: null,
			created_at: "2024-01-01T00:00:00Z",
			updated_at: "2024-01-01T00:00:00Z",
		});
	});

	it("falls back name to slug when name is null", () => {
		const team: Team = {
			id: "team-3",
			slug: "mystery-team",
			name: null,
			short_code: "MYS",
			country_code: "DE",
			founded_year: 2020,
			stadium_name: "Unknown Stadium",
			stadium_capacity: 5000,
			logo_url: null,
			created_at: "2024-01-01T00:00:00Z",
			updated_at: "2024-01-01T00:00:00Z",
		};

		const result = mapTeam(team);

		expect(result.name).toBe("mystery-team");
	});

	it("preserves name when it exists alongside slug", () => {
		const team: Team = {
			id: "team-4",
			slug: "bayern-munchen",
			name: "FC Bayern München",
			short_code: "FCB",
			country_code: "DE",
			founded_year: 1900,
			stadium_name: "Allianz Arena",
			stadium_capacity: 75024,
			logo_url: "https://example.com/bayern.png",
			created_at: "2024-01-01T00:00:00Z",
			updated_at: "2024-01-01T00:00:00Z",
		};

		const result = mapTeam(team);

		expect(result.name).toBe("FC Bayern München");
		expect(result.slug).toBe("bayern-munchen");
	});
});
