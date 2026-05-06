import { supabase } from "@/lib/db";
import type { Team } from "@/lib/types";
import type { SquadPlayerRow } from "./types";

export async function getSquadByTeamSlug(slug: string): Promise<{
	team: {
		id: string;
		slug: string;
		name: string;
		short_code: string | null;
	} | null;
	players: SquadPlayerRow[];
}> {
	// Step 1: Look up team by slug
	const { data: team, error: teamError } = (await supabase
		.from("teams")
		.select("id, slug, name, short_code")
		.eq("slug", slug)
		.single()) as { data: Team | null; error: { message: string } | null };

	if (teamError || !team) {
		return { team: null, players: [] };
	}

	// Step 2: Query player_team_seasons by team_id
	const { data, error } = await supabase
		.from("player_team_seasons")
		.select(`
			shirt_number,
			position_code,
			players (
				id, slug, name, date_of_birth, height_cm, weight_kg, photo_url,
				nationality:countries (code, name, flag_url),
				position:positions (code, label, sort_order)
			)
		`)
		.eq("team_id", team.id)
		.eq("is_current", true)
		.order("shirt_number", { ascending: true });

	if (error) throw error;

	return {
		team: {
			id: team.id,
			slug: team.slug,
			name: team.name ?? "",
			short_code: team.short_code,
		},
		players: (data || []) as SquadPlayerRow[],
	};
}

export function getTopPlayers(seasonId: string, statType: string) {
	return supabase
		.from("player_stats")
		.select(`
			value,
			player:players(id, name, slug, photo_url,
				team:player_team_seasons(team:teams(id, name, slug, logo_url))
			)
		`)
		.eq("season_id", seasonId)
		.eq("stat_type", statType)
		.order("value", { ascending: false })
		.limit(20);
}

export function getPlayerBySlug(slug: string) {
	return supabase
		.from("players")
		.select(
			`
			id, slug, name, date_of_birth, nationality, height_cm, weight_kg, photo_url,
			nationality:countries (code, name, flag_url),
			position:positions (code, label, sort_order),
			player_team_seasons!inner (
				team_id, shirt_number, is_current,
				teams:teams (id, slug, name, short_code)
			)
			`,
		)
		.eq("slug", slug)
		.eq("player_team_seasons.is_current", true)
		.single();
}
