import type { PoolClient } from "pg";

export async function upsertTeam(
	client: PoolClient,
	externalId: string,
	name: string,
	shortName: string,
	slug: string,
): Promise<string> {
	// Try source_mappings first
	const { rows: mapped } = await client.query(
		`SELECT internal_id FROM source_mappings WHERE source = 'promiedos' AND entity_type = 'team' AND external_id = $1`,
		[externalId],
	);
	if (mapped.length > 0) return mapped[0].internal_id;

	// Try by slug
	const { rows: bySlug } = await client.query(
		`SELECT id FROM teams WHERE slug = $1`,
		[slug],
	);
	if (bySlug.length > 0) {
		await client.query(
			`INSERT INTO source_mappings (source, entity_type, external_id, internal_id)
       VALUES ('promiedos', 'team', $1, $2) ON CONFLICT DO NOTHING`,
			[externalId, bySlug[0].id],
		);
		return bySlug[0].id;
	}

	// Try by name
	const { rows: byName } = await client.query(
		`SELECT id FROM teams WHERE name ILIKE $1 OR short_code ILIKE $2`,
		[`%${name}%`, `%${shortName}%`],
	);
	if (byName.length > 0) {
		await client.query(
			`INSERT INTO source_mappings (source, entity_type, external_id, internal_id)
       VALUES ('promiedos', 'team', $1, $2) ON CONFLICT DO NOTHING`,
			[externalId, byName[0].id],
		);
		return byName[0].id;
	}

	throw new Error(`Team not found: ${name} (${externalId})`);
}

export async function upsertFixture(
	client: PoolClient,
	seasonId: string,
	homeTeamId: string,
	awayTeamId: string,
	matchDate: string,
	round: number,
	status: string,
	homeScore: number | null,
	awayScore: number | null,
): Promise<{ id: string; isNew: boolean }> {
	const { rows } = await client.query(
		`INSERT INTO fixtures (season_id, home_team_id, away_team_id, match_date, round, status, home_score, away_score)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     ON CONFLICT (season_id, home_team_id, away_team_id, match_date) DO UPDATE SET
       status = EXCLUDED.status,
       home_score = EXCLUDED.home_score,
       away_score = EXCLUDED.away_score,
       updated_at = now()
     RETURNING id, (xmax = 0) AS is_new`,
		[
			seasonId,
			homeTeamId,
			awayTeamId,
			matchDate,
			round,
			status,
			homeScore,
			awayScore,
		],
	);
	return { id: rows[0].id, isNew: rows[0].is_new };
}

export async function upsertStandings(
	client: PoolClient,
	teamId: string,
	seasonId: string,
	groupName: string,
	points: number,
	played: number,
	won: number,
	drawn: number,
	lost: number,
	goalsFor: number,
	goalsAgainst: number,
): Promise<void> {
	await client.query(
		`INSERT INTO team_season_stats (team_id, season_id, group_name, points, played, won, drawn, lost, goals_for, goals_against)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     ON CONFLICT (team_id, season_id, group_name) DO UPDATE SET
       points = EXCLUDED.points,
       played = EXCLUDED.played,
       won = EXCLUDED.won,
       drawn = EXCLUDED.drawn,
       lost = EXCLUDED.lost,
       goals_for = EXCLUDED.goals_for,
       goals_against = EXCLUDED.goals_against,
       updated_at = now()`,
		[
			teamId,
			seasonId,
			groupName,
			points,
			played,
			won,
			drawn,
			lost,
			goalsFor,
			goalsAgainst,
		],
	);
}

export async function insertMatchEvent(
	client: PoolClient,
	fixtureId: string,
	teamId: string,
	eventType: string,
	minute: number,
	playerName: string | null,
): Promise<void> {
	// Check if exists (no UNIQUE constraint on events)
	const { rows: existing } = await client.query(
		`SELECT id FROM match_events WHERE fixture_id = $1 AND team_id = $2 AND type = $3 AND minute = $4`,
		[fixtureId, teamId, eventType, minute],
	);
	if (existing.length > 0) return;

	let playerId: string | null = null;
	if (playerName) {
		const { rows: players } = await client.query(
			`SELECT id FROM players WHERE name ILIKE $1 OR slug ILIKE $2 LIMIT 1`,
			[`%${playerName}%`, `%${playerName.toLowerCase().replace(/\s+/g, "-")}%`],
		);
		playerId = players[0]?.id || null;
	}

	await client.query(
		`INSERT INTO match_events (fixture_id, team_id, type, minute, player_id, detail)
     VALUES ($1, $2, $3, $4, $5, $6)`,
		[fixtureId, teamId, eventType, minute, playerId, playerName],
	);
}
