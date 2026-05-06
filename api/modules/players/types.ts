export type SquadPlayerRow = {
	shirt_number: number | null;
	position_code: string | null;
	players: {
		id: string;
		slug: string;
		name: string;
		date_of_birth: string | null;
		height_cm: number | null;
		weight_kg: number | null;
		photo_url: string | null;
		nationality: {
			code: string;
			name: string;
			flag_url: string | null;
		} | null;
		position: {
			code: string;
			label: string;
			sort_order: number;
		} | null;
	};
	teams: { id: string; slug: string; name: string | null } | null;
};

export type PlayerDetailRow = {
	id: string;
	slug: string;
	name: string;
	date_of_birth: string | null;
	height_cm: number | null;
	weight_kg: number | null;
	photo_url: string | null;
	nationality: {
		code: string;
		name: string;
		flag_url: string | null;
	} | null;
	position: {
		code: string;
		label: string;
		sort_order: number;
	} | null;
	player_team_seasons: {
		team_id: string;
		shirt_number: number | null;
		is_current: boolean;
		teams: {
			id: string;
			slug: string;
			name: string | null;
			short_code: string | null;
		};
	}[];
};

export interface PlayerWithDetails {
	id: string;
	slug: string;
	name: string;
	shirt_number: number | null;
	position: { code: string; label: string };
	nationality: { code: string; name: string; flag_url: string | null };
	date_of_birth: string | null;
	height_cm: number | null;
	weight_kg: number | null;
	photo_url: string | null;
}

export interface PlayerDetail {
	id: string;
	slug: string;
	name: string;
	shirt_number: number | null;
	position: { code: string; label: string };
	nationality: { code: string; name: string; flag_url: string | null };
	team: { id: string; slug: string; name: string };
	date_of_birth: string | null;
	height_cm: number | null;
	weight_kg: number | null;
	photo_url: string | null;
}

export interface SquadResponse {
	team: { id: string; slug: string; name: string };
	squad: PlayerWithDetails[];
}

export type TopPlayerRow = {
	value: number;
	player: {
		id: string;
		name: string;
		slug: string;
		photo_url: string | null;
		team: {
			team: {
				id: string;
				name: string;
				slug: string;
				logo_url: string | null;
			};
		}[];
	} | null;
};

export interface TopPlayer {
	position: number;
	player: {
		id: string;
		name: string;
		slug: string;
		photo_url: string | null;
	};
	team: {
		id: string;
		name: string;
		slug: string;
		logo_url: string | null;
	} | null;
	value: number;
}
