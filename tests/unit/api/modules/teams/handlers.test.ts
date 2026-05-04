import { Hono } from "hono";
import type { Mock } from "vitest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { listTeams } from "@/api/modules/teams/handlers";
import * as repository from "@/api/modules/teams/repository";

vi.mock("@/api/modules/teams/repository", () => ({
	getTeams: vi.fn(),
	getTeamBySlug: vi.fn(),
	getFixturesByTeamId: vi.fn(),
	getSeasonsByIds: vi.fn(),
	getLeaguesByIds: vi.fn(),
}));

const app = new Hono();
app.get("/teams", listTeams);

describe("listTeams handler", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it("returns 200 with empty array when no teams exist", async () => {
		(repository.getTeams as Mock).mockResolvedValue({
			data: [],
			count: 0,
			error: null,
		});

		const res = await app.request("/teams");
		expect(res.status).toBe(200);

		const body = await res.json();
		expect(body).toEqual({
			data: [],
			meta: { total: 0, page: 1, per_page: 20 },
		});
	});

	it("returns 200 with empty array when data is null", async () => {
		(repository.getTeams as Mock).mockResolvedValue({
			data: null,
			count: 0,
			error: null,
		});

		const res = await app.request("/teams");
		expect(res.status).toBe(200);

		const body = await res.json();
		expect(body.data).toEqual([]);
	});

	it("returns 200 with mapped teams when teams exist", async () => {
		const mockTeams = [
			{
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
				updated_at: "2024-01-01T00:00:00Z",
			},
			{
				id: "team-2",
				slug: "real-madrid",
				name: "Real Madrid",
				short_code: "RMA",
				country_code: "ES",
				founded_year: 1902,
				stadium_name: "Santiago Bernabéu",
				stadium_capacity: 81044,
				logo_url: "https://example.com/madrid.png",
				created_at: "2024-01-01T00:00:00Z",
				updated_at: "2024-01-01T00:00:00Z",
			},
		];

		(repository.getTeams as Mock).mockResolvedValue({
			data: mockTeams,
			count: 2,
			error: null,
		});

		const res = await app.request("/teams?page=1&per_page=20");
		expect(res.status).toBe(200);

		const body = await res.json();
		expect(body.data).toHaveLength(2);
		expect(body.data[0]).toEqual({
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
			updated_at: "2024-01-01T00:00:00Z",
		});
		expect(body.meta).toEqual({ total: 2, page: 1, per_page: 20 });
	});

	it("throws 500 when repository returns an error", async () => {
		(repository.getTeams as Mock).mockResolvedValue({
			data: null,
			count: 0,
			error: { message: "Connection timeout" },
		});

		const res = await app.request("/teams");
		expect(res.status).toBe(500);

		const body = await res.text();
		expect(body).toContain("Connection timeout");
	});

	it("filters by country_code when provided", async () => {
		const mockTeams = [
			{
				id: "team-es-1",
				slug: "atletico-madrid",
				name: "Atlético Madrid",
				short_code: "ATM",
				country_code: "ES",
				founded_year: 1903,
				stadium_name: "Cívitas Metropolitano",
				stadium_capacity: 68456,
				logo_url: "https://example.com/atletico.png",
				created_at: "2024-01-01T00:00:00Z",
				updated_at: "2024-01-01T00:00:00Z",
			},
		];

		(repository.getTeams as Mock).mockResolvedValue({
			data: mockTeams,
			count: 1,
			error: null,
		});

		await app.request("/teams?country_code=ES");

		expect(repository.getTeams).toHaveBeenCalledWith("ES", 1, 20);
	});

	it("uses default pagination when not provided", async () => {
		(repository.getTeams as Mock).mockResolvedValue({
			data: [],
			count: 0,
			error: null,
		});

		await app.request("/teams");

		expect(repository.getTeams).toHaveBeenCalledWith(null, 1, 20);
	});

	it("respects custom pagination parameters", async () => {
		(repository.getTeams as Mock).mockResolvedValue({
			data: [],
			count: 0,
			error: null,
		});

		await app.request("/teams?page=3&per_page=10");

		expect(repository.getTeams).toHaveBeenCalledWith(null, 3, 10);
	});

	it("maps team with null name fallback to slug", async () => {
		const mockTeams = [
			{
				id: "team-3",
				slug: "unknown-club",
				name: null,
				short_code: "UNK",
				country_code: "GB",
				founded_year: null,
				stadium_name: null,
				stadium_capacity: null,
				logo_url: null,
				created_at: "2024-01-01T00:00:00Z",
				updated_at: "2024-01-01T00:00:00Z",
			},
		];

		(repository.getTeams as Mock).mockResolvedValue({
			data: mockTeams,
			count: 1,
			error: null,
		});

		const res = await app.request("/teams");
		const body = await res.json();

		expect(body.data[0].name).toBe("unknown-club");
	});
});
