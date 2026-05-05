import type { Mock } from "vitest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as repository from "@/api/modules/leagues/repository";
import {
	getStandings,
	groupTranslationsByLeague,
	mapLeagueWithTranslations,
	resolveDescription,
	resolveName,
} from "@/api/modules/leagues/service";
import type { League, LeagueTranslation } from "@/lib/types";

vi.mock("@/api/modules/leagues/repository", () => ({
	getCurrentSeasonByLeagueSlug: vi.fn(),
	getStandingsBySeasonId: vi.fn(),
}));

describe("leagues service", () => {
	describe("resolveName", () => {
		const translations: LeagueTranslation[] = [
			{ league_id: "l1", locale: "es", name: "La Liga", description: null },
			{ league_id: "l1", locale: "en", name: "La Liga", description: null },
			{ league_id: "l1", locale: "fr", name: "La Liga", description: null },
		];

		it("returns name for preferred locale", () => {
			expect(resolveName(translations, "en", "fallback")).toBe("La Liga");
		});

		it("falls back to es when preferred locale not found", () => {
			expect(resolveName(translations, "de", "fallback")).toBe("La Liga");
		});

		it("falls back to first translation when no es available", () => {
			const noEs: LeagueTranslation[] = [
				{ league_id: "l1", locale: "fr", name: "Ligue 1", description: null },
			];
			expect(resolveName(noEs, "de", "fallback")).toBe("Ligue 1");
		});

		it("falls back to slug when no translations exist", () => {
			expect(resolveName([], "en", "premier-league")).toBe("premier-league");
		});
	});

	describe("resolveDescription", () => {
		const translations: LeagueTranslation[] = [
			{
				league_id: "l1",
				locale: "es",
				name: "La Liga",
				description: "Primera División",
			},
			{
				league_id: "l1",
				locale: "en",
				name: "La Liga",
				description: "Spanish First Division",
			},
		];

		it("returns description for preferred locale", () => {
			expect(resolveDescription(translations, "en")).toBe(
				"Spanish First Division",
			);
		});

		it("falls back to es description when preferred not found", () => {
			expect(resolveDescription(translations, "de")).toBe("Primera División");
		});

		it("returns null when no translations exist", () => {
			expect(resolveDescription([], "en")).toBeNull();
		});

		it("returns null when translation has no description", () => {
			const noDesc: LeagueTranslation[] = [
				{ league_id: "l1", locale: "en", name: "League", description: null },
			];
			expect(resolveDescription(noDesc, "en")).toBeNull();
		});
	});

	describe("mapLeagueWithTranslations", () => {
		const league: League = {
			id: "league-1",
			slug: "la-liga",
			country_code: "ES",
			tier: 1,
			type: "league",
			logo_url: "https://example.com/laliga.png",
			created_at: "2024-01-01T00:00:00Z",
			updated_at: "2024-01-01T00:00:00Z",
		};

		const translations: LeagueTranslation[] = [
			{
				league_id: "league-1",
				locale: "es",
				name: "La Liga",
				description: "Primera División",
			},
			{
				league_id: "league-1",
				locale: "en",
				name: "La Liga",
				description: "Spanish First Division",
			},
		];

		it("maps league with all fields and translations", () => {
			const result = mapLeagueWithTranslations(league, translations, "en");

			expect(result).toEqual({
				id: "league-1",
				slug: "la-liga",
				country_code: "ES",
				tier: 1,
				type: "league",
				logo_url: "https://example.com/laliga.png",
				name: "La Liga",
				description: "Spanish First Division",
				translations: [
					{
						locale: "es",
						name: "La Liga",
						description: "Primera División",
					},
					{
						locale: "en",
						name: "La Liga",
						description: "Spanish First Division",
					},
				],
			});
		});

		it("uses es locale as default name when locale not found", () => {
			const result = mapLeagueWithTranslations(league, translations, "de");

			expect(result.name).toBe("La Liga");
			expect(result.description).toBe("Primera División");
		});

		it("falls back to slug when no translations", () => {
			const result = mapLeagueWithTranslations(league, [], "en");

			expect(result.name).toBe("la-liga");
			expect(result.description).toBeNull();
			expect(result.translations).toEqual([]);
		});

		it("handles cup type leagues", () => {
			const cupLeague: League = {
				...league,
				type: "cup",
				slug: "copa-del-rey",
			};

			const result = mapLeagueWithTranslations(cupLeague, [], "en");

			expect(result.type).toBe("cup");
			expect(result.name).toBe("copa-del-rey");
		});
	});

	describe("groupTranslationsByLeague", () => {
		it("groups translations by league_id", () => {
			const translations: LeagueTranslation[] = [
				{
					league_id: "l1",
					locale: "es",
					name: "La Liga",
					description: null,
				},
				{
					league_id: "l1",
					locale: "en",
					name: "La Liga",
					description: null,
				},
				{
					league_id: "l2",
					locale: "es",
					name: "Serie A",
					description: null,
				},
			];

			const result = groupTranslationsByLeague(translations);

			expect(result.size).toBe(2);
			expect(result.get("l1")).toHaveLength(2);
			expect(result.get("l2")).toHaveLength(1);
			expect(result.get("l1")?.[0].locale).toBe("es");
			expect(result.get("l1")?.[1].locale).toBe("en");
		});

		it("returns empty map for empty input", () => {
			const result = groupTranslationsByLeague([]);
			expect(result.size).toBe(0);
		});

		it("handles single translation", () => {
			const translations: LeagueTranslation[] = [
				{
					league_id: "l1",
					locale: "en",
					name: "Premier League",
					description: "English top flight",
				},
			];

			const result = groupTranslationsByLeague(translations);

			expect(result.size).toBe(1);
			expect(result.get("l1")).toHaveLength(1);
		});
	});
});

describe("getStandings", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it("returns null when league not found", async () => {
		(repository.getCurrentSeasonByLeagueSlug as Mock).mockResolvedValue({
			data: null,
			error: { message: "Not found" },
		});

		const result = await getStandings("unknown");
		expect(result).toBeNull();
	});

	it("returns mapped standings with positions", async () => {
		(repository.getCurrentSeasonByLeagueSlug as Mock).mockResolvedValue({
			data: [{ id: "season-1" }],
			error: null,
		});

		(repository.getStandingsBySeasonId as Mock).mockResolvedValue({
			data: [
				{
					team: {
						id: "team-1",
						name: "River Plate",
						slug: "river-plate",
						logo_url: null,
						short_code: "RIV",
					},
					points: 30,
					played: 12,
					won: 9,
					drawn: 3,
					lost: 0,
					goals_for: 25,
					goals_against: 8,
					goal_difference: 17,
					form: ["W", "W", "D"],
				},
			],
			error: null,
		});

		const result = await getStandings("liga-profesional");
		expect(result).toHaveLength(1);
		expect(result![0].position).toBe(1);
		expect(result![0].team.name).toBe("River Plate");
	});

	it("handles empty form array", async () => {
		(repository.getCurrentSeasonByLeagueSlug as Mock).mockResolvedValue({
			data: [{ id: "season-1" }],
			error: null,
		});

		(repository.getStandingsBySeasonId as Mock).mockResolvedValue({
			data: [
				{
					team: {
						id: "team-1",
						name: "Test",
						slug: "test",
						logo_url: null,
						short_code: "TST",
					},
					points: 0,
					played: 0,
					won: 0,
					drawn: 0,
					lost: 0,
					goals_for: 0,
					goals_against: 0,
					goal_difference: 0,
					form: null,
				},
			],
			error: null,
		});

		const result = await getStandings("liga-profesional");
		expect(result![0].form).toEqual([]);
	});

	it("throws error when repository returns error", async () => {
		(repository.getCurrentSeasonByLeagueSlug as Mock).mockResolvedValue({
			data: [{ id: "season-1" }],
			error: null,
		});

		(repository.getStandingsBySeasonId as Mock).mockResolvedValue({
			data: null,
			error: { message: "Database connection failed" },
		});

		await expect(getStandings("liga-profesional")).rejects.toThrow(
			"Database connection failed",
		);
	});
});
