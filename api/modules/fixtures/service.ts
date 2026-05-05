import * as repository from "./repository";
import type { FixtureDetail, FixtureWithTeams } from "./types";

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

// reason: DB row shapes come from Supabase join selects, not worth typing every nested relation
function mapFixture(row: any): FixtureWithTeams {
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
		tv_channels: (row.tv_channels || []).map((tv: any) => ({
			id: tv.tv_channel?.id ?? "",
			name: tv.tv_channel?.name ?? "",
			country_code: tv.tv_channel?.country_code ?? null,
			logo_url: tv.tv_channel?.logo_url ?? null,
			streaming: tv.tv_channel?.streaming ?? false,
		})),
	};
}

function mapFixtureDetail(row: any): FixtureDetail {
	return {
		...mapFixture(row),
		events: (row.events || []).map((event: any) => ({
			id: event.id,
			type: event.type,
			minute: event.minute,
			minute_extra: event.minute_extra,
			detail: event.detail,
			team_id: event.team_id,
			player_name: event.player?.name ?? null,
			assist_player_name: event.assist_player?.name ?? null,
		})),
		lineups: (row.lineups || []).map((lineup: any) => ({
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
