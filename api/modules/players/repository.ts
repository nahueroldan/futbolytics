import { jsonObject, query, queryOne } from "@/lib/db";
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
	const { data: team, error: teamError } = await queryOne<
		Pick<Team, "id" | "slug" | "name" | "short_code">
	>("SELECT id, slug, name, short_code FROM teams WHERE slug = $1 LIMIT 2", [
		slug,
	]);

	if (teamError || !team) {
		return { team: null, players: [] };
	}

	// Step 2: Query player_team_seasons by team_id
	const { data, error } = await query<SquadPlayerRow>(
		`SELECT pts.shirt_number, pts.position_code,
			json_build_object(
				'id', p.id, 'slug', p.slug, 'name', p.name,
				'date_of_birth', p.date_of_birth, 'height_cm', p.height_cm,
				'weight_kg', p.weight_kg, 'photo_url', p.photo_url,
				'nationality', ${jsonObject("c", ["code", "name", "flag_url"], "code")},
				'position', ${jsonObject("pos", ["code", "label", "sort_order"], "code")}
			) AS players
		FROM player_team_seasons pts
		JOIN players p ON p.id = pts.player_id
		LEFT JOIN countries c ON c.code = p.nationality
		LEFT JOIN positions pos ON pos.code = p."position"
		WHERE pts.team_id = $1 AND pts.is_current = true
		ORDER BY pts.shirt_number ASC`,
		[team.id],
	);

	if (error) throw error;

	return {
		team: {
			id: team.id,
			slug: team.slug,
			name: team.name ?? "",
			short_code: team.short_code,
		},
		players: data ?? [],
	};
}

export function getTopPlayers(seasonId: string, statType: string) {
	return query(
		`SELECT ps.value,
			CASE WHEN p.id IS NULL THEN NULL ELSE json_build_object(
				'id', p.id, 'name', p.name, 'slug', p.slug, 'photo_url', p.photo_url,
				'team', COALESCE((
					SELECT json_agg(json_build_object('team', json_build_object(
						'id', t.id, 'name', t.name, 'slug', t.slug, 'logo_url', t.logo_url
					)))
					FROM player_team_seasons pts
					JOIN teams t ON t.id = pts.team_id
					WHERE pts.player_id = p.id AND pts.is_current = true
				), '[]'::json)
			) END AS player
		FROM player_stats ps
		LEFT JOIN players p ON p.id = ps.player_id
		WHERE ps.season_id = $1 AND ps.stat_type = $2
		ORDER BY ps.value DESC
		LIMIT 20`,
		[seasonId, statType],
	);
}

export function getPlayerBySlug(slug: string) {
	return queryOne(
		`SELECT p.id, p.slug, p.name, p.date_of_birth, p.height_cm, p.weight_kg, p.photo_url,
			${jsonObject("c", ["code", "name", "flag_url"], "code")} AS nationality,
			${jsonObject("pos", ["code", "label", "sort_order"], "code")} AS position,
			(
				SELECT json_agg(json_build_object(
					'team_id', pts.team_id, 'shirt_number', pts.shirt_number,
					'is_current', pts.is_current,
					'teams', json_build_object(
						'id', t.id, 'slug', t.slug, 'name', t.name, 'short_code', t.short_code
					)
				))
				FROM player_team_seasons pts
				JOIN teams t ON t.id = pts.team_id
				WHERE pts.player_id = p.id AND pts.is_current = true
			) AS player_team_seasons
		FROM players p
		LEFT JOIN countries c ON c.code = p.nationality
		LEFT JOIN positions pos ON pos.code = p."position"
		WHERE p.slug = $1
			AND EXISTS (
				SELECT 1 FROM player_team_seasons x
				WHERE x.player_id = p.id AND x.is_current = true
			)
		LIMIT 2`,
		[slug],
	);
}
