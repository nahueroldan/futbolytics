import type { FixtureStatus } from "@/lib/types";
import * as repository from "./repository";
import type { FixtureDetail, FixtureWithTeams } from "./types";

/** Supabase join row shape from getFixtures select */
interface FixtureRow {
	id: string;
	season_id: string;
	match_date: string;
	round: number;
	status: FixtureStatus;
	home_score: number | null;
	away_score: number | null;
	minute: number | null;
	home_team: {
		id: string;
		name: string | null;
		slug: string;
		logo_url: string | null;
		short_code: string | null;
	} | null;
	away_team: {
		id: string;
		name: string | null;
		slug: string;
		logo_url: string | null;
		short_code: string | null;
	} | null;
	stadium: {
		id: string;
		name: string;
		city: string | null;
		capacity: number | null;
	} | null;
	referee: {
		id: string;
		name: string;
		nationality: string | null;
	} | null;
	tv_channels: Array<{
		tv_channel: {
			id: string;
			name: string;
			country_code: string | null;
			logo_url: string | null;
			streaming: boolean;
		} | null;
	}>;
}

/** Supabase join row shape from getFixtureById select */
interface FixtureDetailRow extends FixtureRow {
	events: Array<{
		id: string;
		type: string;
		minute: number;
		minute_extra: number | null;
		detail: string | null;
		team_id: string;
		player: { name: string | null } | null;
		assist_player: { name: string | null } | null;
	}>;
	lineups: Array<{
		id: string;
		team_id: string;
		is_starter: boolean;
		shirt_number: number | null;
		captain: boolean;
		player: { id: string; name: string | null } | null;
		position: { code: string; label: string } | null;
	}>;
}

export async function listFixtures(params: {
	page: number;
	perPage: number;
	status?: string;
	round?: number;
	date?: string;
	team?: string;
	season?: string;
}) {
	const { data, count, error } = await repository.getFixtures(params);

	if (error) throw new Error(error.message);

	return {
		fixtures: (data || []).map(mapFixture),
		total: count ?? 0,
	};
}

export async function getFixtureDetail(id: string) {
	const { data, error } = await repository.getFixtureById(id);

	if (error) throw new Error(error.message);
	if (!data) return null;

	return mapFixtureDetail(data);
}

function mapFixture(row: FixtureRow): FixtureWithTeams {
	return {
		id: row.id,
		season_id: row.season_id,
		match_date: row.match_date,
		round: row.round,
		status: row.status,
		home_score: row.home_score,
		away_score: row.away_score,
		minute: row.minute,
		home_team: {
			id: row.home_team?.id ?? "",
			name: row.home_team?.name ?? "",
			slug: row.home_team?.slug ?? "",
			logo_url: row.home_team?.logo_url ?? null,
			short_code: row.home_team?.short_code ?? null,
		},
		away_team: {
			id: row.away_team?.id ?? "",
			name: row.away_team?.name ?? "",
			slug: row.away_team?.slug ?? "",
			logo_url: row.away_team?.logo_url ?? null,
			short_code: row.away_team?.short_code ?? null,
		},
		stadium: row.stadium
			? {
					id: row.stadium.id,
					name: row.stadium.name,
					city: row.stadium.city,
					capacity: row.stadium.capacity,
				}
			: null,
		referee: row.referee
			? {
					id: row.referee.id,
					name: row.referee.name,
					nationality: row.referee.nationality,
				}
			: null,
		tv_channels: (row.tv_channels || []).map((tv) => ({
			id: tv.tv_channel?.id ?? "",
			name: tv.tv_channel?.name ?? "",
			country_code: tv.tv_channel?.country_code ?? null,
			logo_url: tv.tv_channel?.logo_url ?? null,
			streaming: tv.tv_channel?.streaming ?? false,
		})),
	};
}

function mapFixtureDetail(row: FixtureDetailRow): FixtureDetail {
	return {
		...mapFixture(row),
		events: (row.events || []).map((event) => ({
			id: event.id,
			type: event.type,
			minute: event.minute,
			minute_extra: event.minute_extra,
			detail: event.detail,
			team_id: event.team_id,
			player_name: event.player?.name ?? null,
			assist_player_name: event.assist_player?.name ?? null,
		})),
		lineups: (row.lineups || []).map((lineup) => ({
			id: lineup.id,
			team_id: lineup.team_id,
			player_name: lineup.player?.name ?? "",
			shirt_number: lineup.shirt_number,
			position: lineup.position?.label ?? null,
			is_starter: lineup.is_starter,
			captain: lineup.captain,
		})),
	};
}
