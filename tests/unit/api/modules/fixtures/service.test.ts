import type { Mock } from "vitest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as repository from "@/api/modules/fixtures/repository";
import { getFixtureDetail, listFixtures } from "@/api/modules/fixtures/service";

vi.mock("@/api/modules/fixtures/repository", () => ({
	getFixtures: vi.fn(),
	getFixtureById: vi.fn(),
}));

const mockDbRow = {
	id: "fixture-1",
	season_id: "season-1",
	match_date: "2024-12-01T20:00:00Z",
	round: 10,
	status: "scheduled",
	home_score: null,
	away_score: null,
	minute: null,
	home_team: {
		id: "team-1",
		name: "FC Barcelona",
		slug: "fc-barcelona",
		logo_url: "https://example.com/barca.png",
		short_code: "BAR",
	},
	away_team: {
		id: "team-2",
		name: "Real Madrid",
		slug: "real-madrid",
		logo_url: "https://example.com/madrid.png",
		short_code: "RMA",
	},
	stadium: {
		id: "stadium-1",
		name: "Camp Nou",
		city: "Barcelona",
		capacity: 99354,
	},
	referee: {
		id: "referee-1",
		name: "Mateu Lahoz",
		nationality: "ES",
	},
	tv_channels: [
		{
			tv_channel: {
				id: "tv-1",
				name: "ESPN",
				country_code: "US",
				logo_url: "https://example.com/espn.png",
				streaming: false,
			},
		},
	],
};

const mockDetailRow = {
	...mockDbRow,
	attendance: 85000,
	events: [
		{
			id: "event-1",
			type: "goal",
			minute: 45,
			minute_extra: null,
			detail: "Right foot",
			team_id: "team-1",
			player: { name: "Lewandowski" },
			assist_player: { name: "Pedri" },
		},
	],
	lineups: [
		{
			id: "lineup-1",
			team_id: "team-1",
			is_starter: true,
			shirt_number: 1,
			captain: false,
			player: { name: "Ter Stegen" },
			position: { code: "GK", label: "Goalkeeper" },
		},
	],
};

describe("listFixtures", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it("maps fixtures correctly with teams, stadium, referee, tv_channels", async () => {
		(repository.getFixtures as Mock).mockResolvedValue({
			data: [mockDbRow],
			count: 1,
			error: null,
		});

		const result = await listFixtures({
			page: 1,
			perPage: 20,
		});

		expect(result.fixtures).toHaveLength(1);
		expect(result.total).toBe(1);

		const fixture = result.fixtures[0];
		expect(fixture.id).toBe("fixture-1");
		expect(fixture.season_id).toBe("season-1");
		expect(fixture.match_date).toBe("2024-12-01T20:00:00Z");
		expect(fixture.round).toBe(10);
		expect(fixture.status).toBe("scheduled");
		expect(fixture.home_score).toBeNull();
		expect(fixture.away_score).toBeNull();

		expect(fixture.home_team).toEqual({
			id: "team-1",
			name: "FC Barcelona",
			slug: "fc-barcelona",
			logo_url: "https://example.com/barca.png",
			short_code: "BAR",
		});

		expect(fixture.away_team).toEqual({
			id: "team-2",
			name: "Real Madrid",
			slug: "real-madrid",
			logo_url: "https://example.com/madrid.png",
			short_code: "RMA",
		});

		expect(fixture.stadium).toEqual({
			id: "stadium-1",
			name: "Camp Nou",
			city: "Barcelona",
			capacity: 99354,
		});

		expect(fixture.referee).toEqual({
			id: "referee-1",
			name: "Mateu Lahoz",
			nationality: "ES",
		});

		expect(fixture.tv_channels).toEqual([
			{
				id: "tv-1",
				name: "ESPN",
				country_code: "US",
				logo_url: "https://example.com/espn.png",
				streaming: false,
			},
		]);
	});

	it("handles null data as empty array", async () => {
		(repository.getFixtures as Mock).mockResolvedValue({
			data: null,
			count: 0,
			error: null,
		});

		const result = await listFixtures({
			page: 1,
			perPage: 20,
		});

		expect(result.fixtures).toEqual([]);
		expect(result.total).toBe(0);
	});

	it("throws error when repository returns error", async () => {
		(repository.getFixtures as Mock).mockResolvedValue({
			data: null,
			count: 0,
			error: { message: "Connection timeout" },
		});

		await expect(listFixtures({ page: 1, perPage: 20 })).rejects.toThrow(
			"Connection timeout",
		);
	});

	it("maps fixture with null team fields gracefully", async () => {
		const rowWithNulls = {
			...mockDbRow,
			home_team: {
				id: "team-3",
				name: null,
				slug: "unknown-club",
				logo_url: null,
				short_code: null,
			},
			stadium: null,
			referee: null,
			tv_channels: null,
		};

		(repository.getFixtures as Mock).mockResolvedValue({
			data: [rowWithNulls],
			count: 1,
			error: null,
		});

		const result = await listFixtures({ page: 1, perPage: 20 });

		expect(result.fixtures[0].home_team.name).toBe("");
		expect(result.fixtures[0].home_team.logo_url).toBeNull();
		expect(result.fixtures[0].stadium).toBeNull();
		expect(result.fixtures[0].referee).toBeNull();
		expect(result.fixtures[0].tv_channels).toEqual([]);
	});

	it("passes filter params to repository", async () => {
		(repository.getFixtures as Mock).mockResolvedValue({
			data: [],
			count: 0,
			error: null,
		});

		await listFixtures({
			page: 2,
			perPage: 10,
			status: "live",
			round: 5,
			date: "2024-12-01",
			team: "fc-barcelona",
			season: "season-1",
		});

		expect(repository.getFixtures).toHaveBeenCalledWith({
			page: 2,
			perPage: 10,
			status: "live",
			round: 5,
			date: "2024-12-01",
			team: "fc-barcelona",
			season: "season-1",
		});
	});
});

describe("getFixtureDetail", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it("maps fixture detail with events and lineups", async () => {
		(repository.getFixtureById as Mock).mockResolvedValue({
			data: mockDetailRow,
			error: null,
		});

		const result = await getFixtureDetail("fixture-1");

		expect(result).not.toBeNull();
		expect(result?.id).toBe("fixture-1");

		expect(result?.events).toEqual([
			{
				id: "event-1",
				type: "goal",
				minute: 45,
				minute_extra: null,
				detail: "Right foot",
				team_id: "team-1",
				player_name: "Lewandowski",
				assist_player_name: "Pedri",
			},
		]);

		expect(result?.lineups).toEqual([
			{
				id: "lineup-1",
				team_id: "team-1",
				player_name: "Ter Stegen",
				shirt_number: 1,
				position: "Goalkeeper",
				is_starter: true,
				captain: false,
			},
		]);
	});

	it("returns null when fixture not found", async () => {
		(repository.getFixtureById as Mock).mockResolvedValue({
			data: null,
			error: null,
		});

		const result = await getFixtureDetail("nonexistent-id");

		expect(result).toBeNull();
	});

	it("throws error when repository returns error", async () => {
		(repository.getFixtureById as Mock).mockResolvedValue({
			data: null,
			error: { message: "Connection timeout" },
		});

		await expect(getFixtureDetail("fixture-1")).rejects.toThrow(
			"Connection timeout",
		);
	});

	it("maps detail with null events and lineups gracefully", async () => {
		const rowNoEvents = {
			...mockDetailRow,
			events: null,
			lineups: null,
		};

		(repository.getFixtureById as Mock).mockResolvedValue({
			data: rowNoEvents,
			error: null,
		});

		const result = await getFixtureDetail("fixture-1");

		expect(result).not.toBeNull();
		expect(result?.events).toEqual([]);
		expect(result?.lineups).toEqual([]);
	});

	it("maps event with null player names gracefully", async () => {
		const rowNullPlayers = {
			...mockDetailRow,
			events: [
				{
					id: "event-2",
					type: "yellowcard",
					minute: 30,
					minute_extra: null,
					detail: null,
					team_id: "team-2",
					player: null,
					assist_player: null,
				},
			],
		};

		(repository.getFixtureById as Mock).mockResolvedValue({
			data: rowNullPlayers,
			error: null,
		});

		const result = await getFixtureDetail("fixture-1");

		expect(result?.events[0].player_name).toBeNull();
		expect(result?.events[0].assist_player_name).toBeNull();
		expect(result?.events[0].detail).toBeNull();
	});
});
