import { describe, expect, it } from "vitest";
import {
	groupTranslationsByLeague,
	mapLeagueWithTranslations,
	resolveDescription,
	resolveName,
} from "@/api/modules/leagues/service";
import type { League, LeagueTranslation } from "@/lib/types";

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
