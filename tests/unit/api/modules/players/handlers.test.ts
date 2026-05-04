import { Hono } from "hono";
import type { Mock } from "vitest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	handleGetPlayer,
	handleGetSquad,
} from "@/api/modules/players/handlers";
import * as repository from "@/api/modules/players/repository";

vi.mock("@/api/modules/players/repository", () => ({
	getSquadByTeamSlug: vi.fn(),
	getPlayerBySlug: vi.fn(),
}));

const app = new Hono();
app.get("/players/:slug", handleGetPlayer);
app.get("/teams/:slug/squad", handleGetSquad);

describe("handleGetPlayer handler", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it("returns 200 with player details including position, nationality, and team", async () => {
		const mockPlayerRow = {
			id: "player-1",
			slug: "lionel-messi",
			name: "Lionel Messi",
			date_of_birth: "1987-06-24",
			height_cm: 170,
			weight_kg: 72,
			photo_url: "https://example.com/messi.png",
			nationality: {
				code: "AR",
				name: "Argentina",
				flag_url: "https://example.com/ar.png",
			},
			position: {
				code: "RW",
				label: "Right Winger",
				sort_order: 3,
			},
			player_team_seasons: [
				{
					team_id: "team-im",
					shirt_number: 10,
					is_current: true,
					teams: {
						id: "team-im",
						slug: "inter-miami",
						name: "Inter Miami CF",
						short_code: "MIA",
					},
				},
			],
		};

		(repository.getPlayerBySlug as Mock).mockResolvedValue({
			data: mockPlayerRow,
			error: null,
		});

		const res = await app.request("/players/lionel-messi");
		expect(res.status).toBe(200);

		const body = await res.json();
		expect(body.data).toEqual({
			id: "player-1",
			slug: "lionel-messi",
			name: "Lionel Messi",
			shirt_number: 10,
			position: {
				code: "RW",
				label: "Right Winger",
			},
			nationality: {
				code: "AR",
				name: "Argentina",
				flag_url: "https://example.com/ar.png",
			},
			team: {
				id: "team-im",
				slug: "inter-miami",
				name: "Inter Miami CF",
			},
			date_of_birth: "1987-06-24",
			height_cm: 170,
			weight_kg: 72,
			photo_url: "https://example.com/messi.png",
		});
	});

	it("returns 404 when player not found", async () => {
		(repository.getPlayerBySlug as Mock).mockResolvedValue({
			data: null,
			error: { code: "PGRST116", message: "Results not found" },
		});

		const res = await app.request("/players/nonexistent-player");
		expect(res.status).toBe(404);

		const body = await res.text();
		expect(body).toContain("Player not found");
	});

	it("returns 500 when repository returns a non-PGRST116 error", async () => {
		(repository.getPlayerBySlug as Mock).mockResolvedValue({
			data: null,
			error: { code: "50001", message: "Database connection failed" },
		});

		const res = await app.request("/players/some-player");
		expect(res.status).toBe(500);

		const body = await res.text();
		expect(body).toContain("Internal Server Error");
	});

	it("returns 400 when player slug is missing", async () => {
		const emptyApp = new Hono();
		emptyApp.get("/players/", handleGetPlayer);

		const res = await emptyApp.request("/players/");
		expect(res.status).toBe(400);

		const body = await res.text();
		expect(body).toContain("Player slug is required");
	});

	it("handles player with null relations gracefully", async () => {
		const mockPlayerRow = {
			id: "player-2",
			slug: "unknown-player",
			name: "Unknown Player",
			date_of_birth: null,
			height_cm: null,
			weight_kg: null,
			photo_url: null,
			nationality: null,
			position: null,
			player_team_seasons: [
				{
					team_id: "team-x",
					shirt_number: null,
					is_current: true,
					teams: null as unknown as {
						id: string;
						slug: string;
						name: string | null;
						short_code: string | null;
					},
				},
			],
		};

		(repository.getPlayerBySlug as Mock).mockResolvedValue({
			data: mockPlayerRow,
			error: null,
		});

		const res = await app.request("/players/unknown-player");
		expect(res.status).toBe(200);

		const body = await res.json();
		expect(body.data.position).toEqual({ code: "", label: "" });
		expect(body.data.nationality).toEqual({
			code: "",
			name: "",
			flag_url: null,
		});
	});
});

describe("handleGetSquad handler", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it("returns 200 with squad data when team exists", async () => {
		(repository.getSquadByTeamSlug as Mock).mockResolvedValue({
			team: {
				id: "team-1",
				slug: "fc-barcelona",
				name: "FC Barcelona",
				short_code: "BAR",
			},
			players: [
				{
					shirt_number: 10,
					position_code: "RW",
					players: {
						id: "p1",
						slug: "messi",
						name: "Lionel Messi",
						date_of_birth: "1987-06-24",
						height_cm: 170,
						weight_kg: 72,
						photo_url: "https://example.com/messi.png",
						nationality: { code: "AR", name: "Argentina", flag_url: null },
						position: { code: "RW", label: "Right Winger", sort_order: 3 },
					},
					teams: { id: "team-1", slug: "fc-barcelona", name: "FC Barcelona" },
				},
			],
		});

		const res = await app.request("/teams/fc-barcelona/squad");
		expect(res.status).toBe(200);

		const body = await res.json();
		expect(body.data.team.slug).toBe("fc-barcelona");
		expect(body.data.squad).toHaveLength(1);
		expect(body.data.squad[0].name).toBe("Lionel Messi");
	});

	it("returns 404 when team not found", async () => {
		(repository.getSquadByTeamSlug as Mock).mockResolvedValue({
			team: null,
			players: [],
		});

		const res = await app.request("/teams/nonexistent/squad");
		expect(res.status).toBe(404);

		const body = await res.text();
		expect(body).toContain("Team not found");
	});

	it("returns 200 with empty squad when team has no players", async () => {
		(repository.getSquadByTeamSlug as Mock).mockResolvedValue({
			team: {
				id: "team-empty",
				slug: "empty-team",
				name: "Empty Team",
				short_code: "EMP",
			},
			players: [],
		});

		const res = await app.request("/teams/empty-team/squad");
		expect(res.status).toBe(200);

		const body = await res.json();
		expect(body.data.squad).toEqual([]);
	});

	it("returns 400 when team slug is missing", async () => {
		const emptyApp = new Hono();
		emptyApp.get("/teams//squad", handleGetSquad);

		const res = await emptyApp.request("/teams//squad");
		expect(res.status).toBe(400);

		const body = await res.text();
		expect(body).toContain("Team slug is required");
	});
});
