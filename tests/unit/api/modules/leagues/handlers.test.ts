import { Hono } from "hono";
import type { Mock } from "vitest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	getLeagueDetail,
	getLeagueSeasons,
	handleGetStandings,
	listLeagues,
} from "@/api/modules/leagues/handlers";
import * as repository from "@/api/modules/leagues/repository";
import * as service from "@/api/modules/leagues/service";

vi.mock("@/api/modules/leagues/repository", () => ({
	getLeagues: vi.fn(),
	getLeagueBySlug: vi.fn(),
	getLeagueTranslationsByLeagueIds: vi.fn(),
	getLeagueTranslationsByLeagueId: vi.fn(),
	getSeasonsByLeagueId: vi.fn(),
	getStandingsBySeasonId: vi.fn(),
	getCurrentSeasonByLeagueSlug: vi.fn(),
}));

vi.mock("@/api/modules/leagues/service", async (importOriginal) => {
	const actual =
		await importOriginal<typeof import("@/api/modules/leagues/service")>();
	return {
		...actual,
		getStandings: vi.fn(),
	};
});

const app = new Hono();
app.get("/leagues", listLeagues);
app.get("/leagues/:slug", getLeagueDetail);
app.get("/leagues/:slug/seasons", getLeagueSeasons);
app.get("/leagues/:slug/standings", handleGetStandings);

describe("listLeagues handler", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it("returns 200 with empty array when no leagues exist", async () => {
		(repository.getLeagues as Mock).mockResolvedValue({
			data: [],
			count: 0,
			error: null,
		});

		const res = await app.request("/leagues");
		expect(res.status).toBe(200);

		const body = await res.json();
		expect(body).toEqual({
			data: [],
			meta: { total: 0, page: 1, per_page: 20 },
		});
	});

	it("returns 200 with empty array when data is null", async () => {
		(repository.getLeagues as Mock).mockResolvedValue({
			data: null,
			count: 0,
			error: null,
		});

		const res = await app.request("/leagues");
		expect(res.status).toBe(200);

		const body = await res.json();
		expect(body.data).toEqual([]);
	});

	it("returns 200 with mapped leagues when leagues exist", async () => {
		const mockLeagues = [
			{
				id: "league-1",
				slug: "la-liga",
				country_code: "ES",
				tier: 1,
				type: "league" as const,
				logo_url: "https://example.com/laliga.png",
				created_at: "2024-01-01T00:00:00Z",
				updated_at: "2024-01-01T00:00:00Z",
			},
		];

		(repository.getLeagues as Mock).mockResolvedValue({
			data: mockLeagues,
			count: 1,
			error: null,
		});

		(repository.getLeagueTranslationsByLeagueIds as Mock).mockResolvedValue({
			data: [
				{
					league_id: "league-1",
					locale: "es",
					name: "La Liga",
					description: "Primera División de España",
				},
				{
					league_id: "league-1",
					locale: "en",
					name: "La Liga",
					description: "Spanish First Division",
				},
			],
			error: null,
		});

		const res = await app.request("/leagues");
		expect(res.status).toBe(200);

		const body = await res.json();
		expect(body.data).toHaveLength(1);
		expect(body.data[0]).toMatchObject({
			id: "league-1",
			slug: "la-liga",
			country_code: "ES",
			tier: 1,
			type: "league",
			name: "La Liga",
			translations: [
				{
					locale: "es",
					name: "La Liga",
					description: "Primera División de España",
				},
				{
					locale: "en",
					name: "La Liga",
					description: "Spanish First Division",
				},
			],
		});
		expect(body.meta).toEqual({ total: 1, page: 1, per_page: 20 });
	});

	it("filters by country_code when provided", async () => {
		(repository.getLeagues as Mock).mockResolvedValue({
			data: [],
			count: 0,
			error: null,
		});

		await app.request("/leagues?country_code=ES");

		expect(repository.getLeagues).toHaveBeenCalledWith("ES", null, 1, 20);
	});

	it("filters by tier when provided", async () => {
		(repository.getLeagues as Mock).mockResolvedValue({
			data: [],
			count: 0,
			error: null,
		});

		await app.request("/leagues?tier=1");

		expect(repository.getLeagues).toHaveBeenCalledWith(null, 1, 1, 20);
	});

	it("filters by both country_code and tier when both provided", async () => {
		(repository.getLeagues as Mock).mockResolvedValue({
			data: [],
			count: 0,
			error: null,
		});

		await app.request("/leagues?country_code=ES&tier=2");

		expect(repository.getLeagues).toHaveBeenCalledWith("ES", 2, 1, 20);
	});

	it("ignores invalid tier values (NaN)", async () => {
		(repository.getLeagues as Mock).mockResolvedValue({
			data: [],
			count: 0,
			error: null,
		});

		await app.request("/leagues?tier=abc");

		expect(repository.getLeagues).toHaveBeenCalledWith(null, null, 1, 20);
	});

	it("throws 500 when repository returns an error", async () => {
		(repository.getLeagues as Mock).mockResolvedValue({
			data: null,
			count: 0,
			error: { message: "Connection refused" },
		});

		const res = await app.request("/leagues");
		expect(res.status).toBe(500);

		const body = await res.text();
		expect(body).toContain("Connection refused");
	});

	it("throws 500 when translations query returns an error", async () => {
		(repository.getLeagues as Mock).mockResolvedValue({
			data: [
				{
					id: "league-1",
					slug: "premier-league",
					country_code: "GB",
					tier: 1,
					type: "league",
					logo_url: null,
					created_at: "2024-01-01T00:00:00Z",
					updated_at: "2024-01-01T00:00:00Z",
				},
			],
			count: 1,
			error: null,
		});

		(repository.getLeagueTranslationsByLeagueIds as Mock).mockResolvedValue({
			data: null,
			error: { message: "Translation service unavailable" },
		});

		const res = await app.request("/leagues");
		expect(res.status).toBe(500);

		const body = await res.text();
		expect(body).toContain("Translation service unavailable");
	});

	it("uses default pagination when not specified", async () => {
		(repository.getLeagues as Mock).mockResolvedValue({
			data: [],
			count: 0,
			error: null,
		});

		await app.request("/leagues");

		expect(repository.getLeagues).toHaveBeenCalledWith(null, null, 1, 20);
	});

	it("respects custom pagination", async () => {
		(repository.getLeagues as Mock).mockResolvedValue({
			data: [],
			count: 0,
			error: null,
		});

		await app.request("/leagues?page=2&per_page=5");

		expect(repository.getLeagues).toHaveBeenCalledWith(null, null, 2, 5);
	});
});

describe("getLeagueDetail handler", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it("returns 200 with league detail including translations", async () => {
		(repository.getLeagueBySlug as Mock).mockResolvedValue({
			data: {
				id: "league-1",
				slug: "la-liga",
				country_code: "ES",
				tier: 1,
				type: "league",
				logo_url: "https://example.com/laliga.png",
				created_at: "2024-01-01T00:00:00Z",
				updated_at: "2024-01-01T00:00:00Z",
			},
			error: null,
		});

		(repository.getLeagueTranslationsByLeagueId as Mock).mockResolvedValue({
			data: [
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
			],
			error: null,
		});

		const res = await app.request("/leagues/la-liga");
		expect(res.status).toBe(200);

		const body = await res.json();
		expect(body.data).toMatchObject({
			id: "league-1",
			slug: "la-liga",
			name: "La Liga",
			country_code: "ES",
		});
		expect(body.data.translations).toHaveLength(2);
	});

	it("returns 404 when league not found (PGRST116)", async () => {
		(repository.getLeagueBySlug as Mock).mockResolvedValue({
			data: null,
			error: { code: "PGRST116", message: "Results not found" },
		});

		const res = await app.request("/leagues/nonexistent");
		expect(res.status).toBe(404);

		const body = await res.text();
		expect(body).toContain("League not found");
	});

	it("returns 404 when data is null and no error", async () => {
		(repository.getLeagueBySlug as Mock).mockResolvedValue({
			data: null,
			error: null,
		});

		const res = await app.request("/leagues/ghost-league");
		expect(res.status).toBe(404);

		const body = await res.text();
		expect(body).toContain("League not found");
	});

	it("returns 500 when league repository returns non-PGRST116 error", async () => {
		(repository.getLeagueBySlug as Mock).mockResolvedValue({
			data: null,
			error: { code: "50001", message: "Database error" },
		});

		const res = await app.request("/leagues/some-league");
		expect(res.status).toBe(500);

		const body = await res.text();
		expect(body).toContain("Database error");
	});

	it("returns 500 when translations query fails", async () => {
		(repository.getLeagueBySlug as Mock).mockResolvedValue({
			data: {
				id: "league-1",
				slug: "la-liga",
				country_code: "ES",
				tier: 1,
				type: "league",
				logo_url: null,
				created_at: "2024-01-01T00:00:00Z",
				updated_at: "2024-01-01T00:00:00Z",
			},
			error: null,
		});

		(repository.getLeagueTranslationsByLeagueId as Mock).mockResolvedValue({
			data: null,
			error: { message: "Translation service down" },
		});

		const res = await app.request("/leagues/la-liga");
		expect(res.status).toBe(500);

		const body = await res.text();
		expect(body).toContain("Translation service down");
	});
});

describe("getLeagueSeasons handler", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it("returns 200 with seasons for a valid league", async () => {
		(repository.getLeagueBySlug as Mock).mockResolvedValue({
			data: {
				id: "league-1",
				slug: "la-liga",
				country_code: "ES",
				tier: 1,
				type: "league",
				logo_url: null,
				created_at: "2024-01-01T00:00:00Z",
				updated_at: "2024-01-01T00:00:00Z",
			},
			error: null,
		});

		(repository.getSeasonsByLeagueId as Mock).mockResolvedValue({
			data: [
				{
					id: "s1",
					name: "2024/25",
					year_start: 2024,
					year_end: 2025,
					is_current: true,
				},
				{
					id: "s2",
					name: "2023/24",
					year_start: 2023,
					year_end: 2024,
					is_current: false,
				},
			],
			error: null,
		});

		const res = await app.request("/leagues/la-liga/seasons");
		expect(res.status).toBe(200);

		const body = await res.json();
		expect(body.data).toHaveLength(2);
	});

	it("returns 200 with empty array when league has no seasons", async () => {
		(repository.getLeagueBySlug as Mock).mockResolvedValue({
			data: {
				id: "league-1",
				slug: "la-liga",
				country_code: "ES",
				tier: 1,
				type: "league",
				logo_url: null,
				created_at: "2024-01-01T00:00:00Z",
				updated_at: "2024-01-01T00:00:00Z",
			},
			error: null,
		});

		(repository.getSeasonsByLeagueId as Mock).mockResolvedValue({
			data: null,
			error: null,
		});

		const res = await app.request("/leagues/la-liga/seasons");
		expect(res.status).toBe(200);

		const body = await res.json();
		expect(body.data).toEqual([]);
	});

	it("returns 404 when league not found (PGRST116)", async () => {
		(repository.getLeagueBySlug as Mock).mockResolvedValue({
			data: null,
			error: { code: "PGRST116", message: "Results not found" },
		});

		const res = await app.request("/leagues/nonexistent/seasons");
		expect(res.status).toBe(404);
	});

	it("returns 404 when league data is null", async () => {
		(repository.getLeagueBySlug as Mock).mockResolvedValue({
			data: null,
			error: null,
		});

		const res = await app.request("/leagues/ghost/seasons");
		expect(res.status).toBe(404);
	});

	it("returns 500 when league lookup fails", async () => {
		(repository.getLeagueBySlug as Mock).mockResolvedValue({
			data: null,
			error: { code: "50001", message: "Connection failed" },
		});

		const res = await app.request("/leagues/la-liga/seasons");
		expect(res.status).toBe(500);
	});

	it("returns 500 when seasons query fails", async () => {
		(repository.getLeagueBySlug as Mock).mockResolvedValue({
			data: {
				id: "league-1",
				slug: "la-liga",
				country_code: "ES",
				tier: 1,
				type: "league",
				logo_url: null,
				created_at: "2024-01-01T00:00:00Z",
				updated_at: "2024-01-01T00:00:00Z",
			},
			error: null,
		});

		(repository.getSeasonsByLeagueId as Mock).mockResolvedValue({
			data: null,
			error: { message: "Seasons query timeout" },
		});

		const res = await app.request("/leagues/la-liga/seasons");
		expect(res.status).toBe(500);

		const body = await res.text();
		expect(body).toContain("Seasons query timeout");
	});
});

describe("handleGetStandings", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it("returns 400 when slug is missing", async () => {
		const mockC = {
			req: {
				param: vi.fn().mockReturnValue(""),
				query: vi.fn(),
			},
		} as unknown as Parameters<typeof handleGetStandings>[0];

		await expect(handleGetStandings(mockC)).rejects.toThrow();
		try {
			await handleGetStandings(mockC);
		} catch (e: any) {
			expect(e.status).toBe(400);
			expect(e.message).toContain("League slug is required");
		}
	});

	it("returns 404 when league not found", async () => {
		(service.getStandings as Mock).mockResolvedValue(null);
		const res = await app.request("/leagues/unknown/standings");
		expect(res.status).toBe(404);
	});

	it("returns 200 with standings data", async () => {
		const mockStandings = [
			{
				position: 1,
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
				form: ["W", "W", "D", "W", "L"],
			},
		];

		(service.getStandings as Mock).mockResolvedValue(mockStandings);
		const res = await app.request("/leagues/liga-profesional/standings");
		expect(res.status).toBe(200);

		const body = await res.json();
		expect(body.data).toHaveLength(1);
		expect(body.data[0].position).toBe(1);
		expect(body.data[0].team.name).toBe("River Plate");
	});

	it("passes season query param to service", async () => {
		(service.getStandings as Mock).mockResolvedValue([]);
		await app.request("/leagues/liga-profesional/standings?season=abc-123");
		expect(service.getStandings).toHaveBeenCalledWith(
			"liga-profesional",
			"abc-123",
			undefined,
		);
	});
});
