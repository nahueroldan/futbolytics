import { Pool } from "pg";

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------
const ESPN_STANDINGS_URL =
	"https://site.api.espn.com/apis/v2/sports/soccer/arg.1/standings";
const LEAGUE_SLUG = "liga-profesional";

function buildConnectionString(): string {
	const url = process.env.DATABASE_URL;
	if (!url) {
		console.error("Error: DATABASE_URL is required");
		process.exit(1);
	}
	return url;
}

// ---------------------------------------------------------------------------
// ESPN API types
// ---------------------------------------------------------------------------
interface EspnTeam {
	id: string;
	location: string;
	name: string;
	abbreviation: string;
	logos?: Array<{ href: string }>;
}

interface EspnStat {
	name: string;
	value: number;
}

interface EspnEntry {
	team: EspnTeam;
	stats: EspnStat[];
}

interface EspnStandingsResponse {
	children: Array<{
		name: string;
		standings: {
			season: number;
			entries: EspnEntry[];
		};
	}>;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
async function fetchJson<T>(url: string): Promise<T> {
	const res = await fetch(url);
	if (!res.ok) throw new Error(`HTTP ${res.status}: ${url}`);
	return res.json() as Promise<T>;
}

function getStat(stats: EspnStat[], name: string): number {
	return stats.find((s) => s.name === name)?.value ?? 0;
}

function slugify(name: string): string {
	return name
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "")
		.toLowerCase()
		.replace(/\s+/g, "-")
		.replace(/[^a-z0-9-]/g, "");
}

// ---------------------------------------------------------------------------
// Main sync function
// ---------------------------------------------------------------------------
async function syncStandings() {
	const pool = new Pool({ connectionString: buildConnectionString() });
	const client = await pool.connect();

	try {
		// Step 1: Get current season ID
		console.log("Fetching current season...");
		const { rows: seasons } = await client.query(
			`SELECT id, year_start FROM seasons WHERE is_current = true AND league_id IN (
				SELECT id FROM leagues WHERE slug = $1
			) LIMIT 1`,
			[LEAGUE_SLUG],
		);

		if (seasons.length === 0) {
			console.error("No current season found. Run seed first.");
			process.exit(1);
		}
		const seasonId = seasons[0].id;
		const seasonYear = seasons[0].year_start;
		console.log(`Using season: ${seasonId} (${seasonYear})`);

		// Step 2: Fetch standings from ESPN
		console.log("Fetching ESPN standings...");
		const espnData = await fetchJson<EspnStandingsResponse>(ESPN_STANDINGS_URL);

		const group = espnData.children[0];
		if (!group?.standings?.entries) {
			console.error("No standings data found in ESPN response");
			process.exit(1);
		}

		const entries = group.standings.entries;
		console.log(`Found ${entries.length} teams in standings`);

		// Step 3: Upsert each team's stats
		let updated = 0;
		let skipped = 0;

		for (const entry of entries) {
			const teamName = entry.team.name;
			const teamSlug = slugify(teamName);

			// Look up team by slug or name
			const { rows: teams } = await client.query(
				"SELECT id FROM teams WHERE slug = $1 OR name ILIKE $2",
				[teamSlug, `%${teamName}%`],
			);

			if (teams.length === 0) {
				console.log(`  Skipping: team not found (${teamName})`);
				skipped++;
				continue;
			}

			const teamId = teams[0].id;
			const stats = entry.stats;

			// Extract stats
			const played = getStat(stats, "gamesPlayed");
			const won = getStat(stats, "wins");
			const drawn = getStat(stats, "ties");
			const lost = getStat(stats, "losses");
			const points = getStat(stats, "points");
			const goalsFor = getStat(stats, "pointsFor");
			const goalsAgainst = getStat(stats, "pointsAgainst");

			// Upsert into team_season_stats
			await client.query(
				`INSERT INTO team_season_stats (team_id, season_id, points, played, won, drawn, lost, goals_for, goals_against)
				 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
				 ON CONFLICT (team_id, season_id) DO UPDATE SET
					points = EXCLUDED.points,
					played = EXCLUDED.played,
					won = EXCLUDED.won,
					drawn = EXCLUDED.drawn,
					lost = EXCLUDED.lost,
					goals_for = EXCLUDED.goals_for,
					goals_against = EXCLUDED.goals_against,
					updated_at = NOW()`,
				[
					teamId,
					seasonId,
					points,
					played,
					won,
					drawn,
					lost,
					goalsFor,
					goalsAgainst,
				],
			);

			updated++;
			console.log(
				`  ${teamName}: ${points} pts (${played}P ${won}W ${drawn}D ${lost}L)`,
			);
		}

		console.log(`\n✅ Sync complete: ${updated} updated, ${skipped} skipped`);
	} catch (error) {
		console.error("Sync failed:", error);
		process.exit(1);
	} finally {
		client.release();
		await pool.end();
	}
}

syncStandings();
