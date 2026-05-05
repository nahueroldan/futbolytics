import type { FixtureStatus } from "@/lib/types";

export interface FixtureWithTeams {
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
		name: string;
		slug: string;
		logo_url: string | null;
		short_code: string | null;
	};
	away_team: {
		id: string;
		name: string;
		slug: string;
		logo_url: string | null;
		short_code: string | null;
	};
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
		id: string;
		name: string;
		country_code: string | null;
		logo_url: string | null;
		streaming: boolean;
	}>;
}

export interface FixtureDetail extends FixtureWithTeams {
	events: Array<{
		id: string;
		type: string;
		minute: number;
		minute_extra: number | null;
		detail: string | null;
		team_id: string;
		player_name: string | null;
		assist_player_name: string | null;
	}>;
	lineups: Array<{
		id: string;
		team_id: string;
		player_name: string;
		shirt_number: number | null;
		position: string | null;
		is_starter: boolean;
		captain: boolean;
	}>;
}
