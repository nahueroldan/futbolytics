export interface LeagueWithTranslations {
	id: string;
	slug: string;
	country_code: string;
	tier: number;
	type: "league" | "cup";
	logo_url: string | null;
	name: string;
	description: string | null;
	translations: {
		locale: string;
		name: string;
		description: string | null;
	}[];
}

export interface StandingRow {
	position: number;
	group: string | null;
	team: {
		id: string;
		name: string;
		slug: string;
		logo_url: string | null;
		short_code: string | null;
	};
	points: number;
	played: number;
	won: number;
	drawn: number;
	lost: number;
	goals_for: number;
	goals_against: number;
	goal_difference: number;
	form: string[];
}
