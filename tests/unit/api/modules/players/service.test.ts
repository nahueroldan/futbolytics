import type { Mock } from "vitest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as repository from "@/api/modules/players/repository";
import {
	getPlayer,
	getSquad,
	getTopPlayers,
} from "@/api/modules/players/service";
import type {
	PlayerDetailRow,
	SquadPlayerRow,
	TopPlayerRow,
} from "@/api/modules/players/types";

vi.mock("@/api/modules/players/repository", () => ({
	getSquadByTeamSlug: vi.fn(),
	getPlayerBySlug: vi.fn(),
	getTopPlayers: vi.fn(),
}));

describe("players service", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	describe("getSquad", () => {
		it("returns squad with team and mapped players", async () => {
			const mockSquadData = {
				team: {
					id: "team-1",
					slug: "fc-barcelona",
					name: "FC Barcelona",
					short_code: "BAR",
				},
				players: [
					{
						shirt_number: 1,
						position_code: "GK",
						players: {
							id: "p1",
							slug: "ter-stegen",
							name: "Marc-André ter Stegen",
							date_of_birth: "1992-04-30",
							height_cm: 187,
							weight_kg: 85,
							photo_url: "https://example.com/terstegen.png",
							nationality: {
								code: "DE",
								name: "Germany",
								flag_url: "https://example.com/de.png",
							},
							position: {
								code: "GK",
								label: "Goalkeeper",
								sort_order: 1,
							},
						},
						teams: {
							id: "team-1",
							slug: "fc-barcelona",
							name: "FC Barcelona",
						},
					},
				] as SquadPlayerRow[],
			};

			(repository.getSquadByTeamSlug as Mock).mockResolvedValue(mockSquadData);

			const result = await getSquad("fc-barcelona");

			expect(result).toEqual({
				team: {
					id: "team-1",
					slug: "fc-barcelona",
					name: "FC Barcelona",
				},
				squad: [
					{
						id: "p1",
						slug: "ter-stegen",
						name: "Marc-André ter Stegen",
						shirt_number: 1,
						position: { code: "GK", label: "Goalkeeper" },
						nationality: {
							code: "DE",
							name: "Germany",
							flag_url: "https://example.com/de.png",
						},
						date_of_birth: "1992-04-30",
						height_cm: 187,
						weight_kg: 85,
						photo_url: "https://example.com/terstegen.png",
					},
				],
			});
		});

		it("returns null when team not found", async () => {
			(repository.getSquadByTeamSlug as Mock).mockResolvedValue({
				team: null,
				players: [],
			});

			const result = await getSquad("nonexistent-team");

			expect(result).toBeNull();
		});

		it("returns empty squad when team has no players", async () => {
			(repository.getSquadByTeamSlug as Mock).mockResolvedValue({
				team: {
					id: "team-empty",
					slug: "empty-team",
					name: "Empty Team",
					short_code: "EMP",
				},
				players: [],
			});

			const result = await getSquad("empty-team");

			expect(result).toEqual({
				team: {
					id: "team-empty",
					slug: "empty-team",
					name: "Empty Team",
				},
				squad: [],
			});
		});
	});

	describe("getPlayer", () => {
		it("returns player detail with all nested relations", async () => {
			const mockRow: PlayerDetailRow = {
				id: "player-1",
				slug: "vinicius-jr",
				name: "Vinícius Júnior",
				date_of_birth: "2000-07-12",
				height_cm: 176,
				weight_kg: 73,
				photo_url: "https://example.com/vini.png",
				nationality: {
					code: "BR",
					name: "Brazil",
					flag_url: "https://example.com/br.png",
				},
				position: {
					code: "LW",
					label: "Left Winger",
					sort_order: 3,
				},
				player_team_seasons: [
					{
						team_id: "team-rm",
						shirt_number: 7,
						is_current: true,
						teams: {
							id: "team-rm",
							slug: "real-madrid",
							name: "Real Madrid",
							short_code: "RMA",
						},
					},
				],
			};

			(repository.getPlayerBySlug as Mock).mockResolvedValue({
				data: mockRow,
				error: null,
			});

			const result = await getPlayer("vinicius-jr");

			expect(result).toEqual({
				id: "player-1",
				slug: "vinicius-jr",
				name: "Vinícius Júnior",
				shirt_number: 7,
				position: { code: "LW", label: "Left Winger" },
				nationality: {
					code: "BR",
					name: "Brazil",
					flag_url: "https://example.com/br.png",
				},
				team: {
					id: "team-rm",
					slug: "real-madrid",
					name: "Real Madrid",
				},
				date_of_birth: "2000-07-12",
				height_cm: 176,
				weight_kg: 73,
				photo_url: "https://example.com/vini.png",
			});
		});

		it("handles missing team relation", async () => {
			const mockRow: PlayerDetailRow = {
				id: "player-2",
				slug: "free-agent",
				name: "Free Agent",
				date_of_birth: "1995-01-01",
				height_cm: 180,
				weight_kg: 75,
				photo_url: null,
				nationality: {
					code: "US",
					name: "United States",
					flag_url: "https://example.com/us.png",
				},
				position: {
					code: "ST",
					label: "Striker",
					sort_order: 4,
				},
				player_team_seasons: [],
			};

			(repository.getPlayerBySlug as Mock).mockResolvedValue({
				data: mockRow,
				error: null,
			});

			const result = await getPlayer("free-agent");

			expect(result).not.toBeNull();
			expect(result?.team).toEqual({
				id: "",
				slug: "",
				name: "",
			});
			expect(result?.shirt_number).toBeNull();
		});

		it("returns null when player not found (PGRST116)", async () => {
			(repository.getPlayerBySlug as Mock).mockResolvedValue({
				data: null,
				error: { code: "PGRST116", message: "Results not found" },
			});

			const result = await getPlayer("nonexistent");

			expect(result).toBeNull();
		});

		it("throws error when repository returns non-PGRST116 error", async () => {
			(repository.getPlayerBySlug as Mock).mockResolvedValue({
				data: null,
				error: { code: "50001", message: "DB error" },
			});

			await expect(getPlayer("some-player")).rejects.toThrow("DB error");
		});

		it("returns null when data is null and no error", async () => {
			(repository.getPlayerBySlug as Mock).mockResolvedValue({
				data: null,
				error: null,
			});

			const result = await getPlayer("ghost-player");

			expect(result).toBeNull();
		});

		it("handles null position and nationality gracefully", async () => {
			const mockRow: PlayerDetailRow = {
				id: "player-3",
				slug: "minimal-player",
				name: "Minimal Player",
				date_of_birth: null,
				height_cm: null,
				weight_kg: null,
				photo_url: null,
				nationality: null,
				position: null,
				player_team_seasons: [
					{
						team_id: "team-x",
						shirt_number: 99,
						is_current: true,
						teams: {
							id: "team-x",
							slug: "some-team",
							name: "Some Team",
							short_code: "STM",
						},
					},
				],
			};

			(repository.getPlayerBySlug as Mock).mockResolvedValue({
				data: mockRow,
				error: null,
			});

			const result = await getPlayer("minimal-player");

			expect(result?.position).toEqual({ code: "", label: "" });
			expect(result?.nationality).toEqual({
				code: "",
				name: "",
				flag_url: null,
			});
			expect(result?.shirt_number).toBe(99);
		});
	});

	describe("getTopPlayers", () => {
		it("returns mapped top players with position index starting at 1", async () => {
			const mockRows: TopPlayerRow[] = [
				{
					value: 12,
					player: {
						id: "p1",
						name: "Goal Machine",
						slug: "goal-machine",
						photo_url: "https://example.com/p1.png",
						team: [
							{
								team: {
									id: "t1",
									name: "Team Alpha",
									slug: "team-alpha",
									logo_url: "https://example.com/t1.png",
								},
							},
						],
					},
				},
				{
					value: 9,
					player: {
						id: "p2",
						name: "Net Buster",
						slug: "net-buster",
						photo_url: "https://example.com/p2.png",
						team: [
							{
								team: {
									id: "t2",
									name: "Team Beta",
									slug: "team-beta",
									logo_url: null,
								},
							},
						],
					},
				},
			];

			(repository.getTopPlayers as Mock).mockResolvedValue({
				data: mockRows,
				error: null,
			});

			const result = await getTopPlayers("season-1", "goals");

			expect(result).toEqual([
				{
					position: 1,
					player: {
						id: "p1",
						name: "Goal Machine",
						slug: "goal-machine",
						photo_url: "https://example.com/p1.png",
					},
					team: {
						id: "t1",
						name: "Team Alpha",
						slug: "team-alpha",
						logo_url: "https://example.com/t1.png",
					},
					value: 12,
				},
				{
					position: 2,
					player: {
						id: "p2",
						name: "Net Buster",
						slug: "net-buster",
						photo_url: "https://example.com/p2.png",
					},
					team: {
						id: "t2",
						name: "Team Beta",
						slug: "team-beta",
						logo_url: null,
					},
					value: 9,
				},
			]);

			expect(repository.getTopPlayers).toHaveBeenCalledWith(
				"season-1",
				"goals",
			);
		});

		it("handles null player and team gracefully", async () => {
			const mockRows: TopPlayerRow[] = [
				{
					value: 5,
					player: null,
				},
			];

			(repository.getTopPlayers as Mock).mockResolvedValue({
				data: mockRows,
				error: null,
			});

			const result = await getTopPlayers("season-1", "assists");

			expect(result).toEqual([
				{
					position: 1,
					player: {
						id: "",
						name: "",
						slug: "",
						photo_url: null,
					},
					team: null,
					value: 5,
				},
			]);
		});

		it("returns empty array when repository returns null data", async () => {
			(repository.getTopPlayers as Mock).mockResolvedValue({
				data: null,
				error: null,
			});

			const result = await getTopPlayers("season-1", "yellow_cards");

			expect(result).toEqual([]);
		});

		it("returns empty array when repository returns empty data", async () => {
			(repository.getTopPlayers as Mock).mockResolvedValue({
				data: [],
				error: null,
			});

			const result = await getTopPlayers("season-1", "goals");

			expect(result).toEqual([]);
		});
	});
});
