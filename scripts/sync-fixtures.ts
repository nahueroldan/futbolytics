import { Pool } from "pg";

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------
const ESPN_BASE =
	"https://site.api.espn.com/apis/site/v2/sports/soccer/arg.1/scoreboard";
const LEAGUE_SLUG = "liga-profesional";

function buildConnectionString(): string {
	const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
	if (!url) {
		console.error(`Error: DATABASE_URL_UNPOOLED (or DATABASE_URL) is required for direct Postgres access.

Get it from: Neon Console -> Connect -> Connection string (use the unpooled/direct one)
Format: postgresql://[user]:[password]@[endpoint].[region].aws.neon.tech/[db]?sslmode=require

Add to .env.local:
DATABASE_URL_UNPOOLED=postgresql://USER:PASSWORD@HOST/DB?sslmode=require`);
		process.exit(1);
	}
	return url;
}

// ---------------------------------------------------------------------------
// ESPN API types
// ---------------------------------------------------------------------------
interface EspnResponse {
	leagues: Array<{
		calendar: string[];
		season: { year: number };
	}>;
	events: Array<{
		id: string;
		date: string;
		season: { year: number; type: { name: string } };
		competitions: Array<{
			venue?: {
				fullName: string;
				address?: { city?: string };
			};
			status: {
				type: {
					state: string; // "pre" | "in" | "post"
					completed: boolean;
					detail: string;
				};
			};
			competitors: Array<{
				homeAway: "home" | "away";
				score: string;
				team: {
					id: string;
					displayName: string;
					abbreviation: string;
				};
			}>;
			details?: Array<{
				type: { id: string; text: string };
				clock: { value: number; displayValue: string };
				team: { id: string };
				athletesInvolved?: Array<{
					id: string;
					displayName: string;
				}>;
			}>;
		}>;
	}>;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function mapStatus(espnState: string): string {
	switch (espnState) {
		case "pre":
			return "scheduled";
		case "in":
			return "live";
		case "post":
			return "finished";
		default:
			return "scheduled";
	}
}

function mapEventType(espnText: string): string | null {
	const text = espnText.toLowerCase();
	if (text.includes("own goal")) return "own_goal";
	if (text.includes("goal")) return "goal";
	if (text.includes("yellow card")) return "yellow_card";
	if (text.includes("red card")) return "red_card";
	if (text.includes("substitution")) return "substitution_in";
	return null;
}

function parseMinute(detail: string): number {
	// Handles formats like "45'+2'", "90'+3'", "72'"
	const match = detail.match(/(\d+)/);
	return match ? Number.parseInt(match[1], 10) : 0;
}

async function fetchJson<T>(url: string): Promise<T> {
	const res = await fetch(url);
	if (!res.ok) throw new Error(`HTTP ${res.status}: ${url}`);
	return res.json() as Promise<T>;
}

async function sleep(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

function slugify(name: string): string {
	return name
		.toLowerCase()
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "")
		.replace(/\s+/g, "-")
		.replace(/[^a-z0-9-]/g, "");
}

// ---------------------------------------------------------------------------
// Main sync function
// ---------------------------------------------------------------------------
async function syncFixtures() {
	console.log("═══════════════════════════════════════════");
	console.log("  futbolytics — Sync Fixtures (ESPN → pg)");
	console.log("═══════════════════════════════════════════");

	const pool = new Pool({ connectionString: buildConnectionString() });
	const client = await pool.connect();

	try {
		// Step 1: Get calendar dates from ESPN
		console.log("\nFetching ESPN calendar...");
		const calendarRes = await fetchJson<EspnResponse>(
			`${ESPN_BASE}?dates=20260101`,
		);

		const calendar = calendarRes.leagues[0]?.calendar || [];
		console.log(`Found ${calendar.length} match dates`);

		if (calendar.length === 0) {
			console.error("No calendar dates returned from ESPN.");
			process.exit(1);
		}

		// Step 2: Get current season ID from DB
		const { rows: seasons } = await client.query(
			`SELECT id FROM seasons WHERE is_current = true AND league_id IN (
				SELECT id FROM leagues WHERE slug = $1
			) LIMIT 1`,
			[LEAGUE_SLUG],
		);

		if (seasons.length === 0) {
			console.error("No current season found. Run seed first.");
			process.exit(1);
		}
		const seasonId = seasons[0].id;
		console.log(`Using season: ${seasonId}`);

		// Step 3: Process each date
		let totalInserted = 0;
		let totalSkipped = 0;

		for (let i = 0; i < calendar.length; i++) {
			const dateStr = calendar[i].split("T")[0].replace(/-/g, "");
			const round = i + 1;

			console.log(`\n── Round ${round} (${dateStr}) ──`);

			const dateRes = await fetchJson<EspnResponse>(
				`${ESPN_BASE}?dates=${dateStr}`,
			);

			for (const event of dateRes.events) {
				const comp = event.competitions[0];
				if (!comp) continue;

				const homeComp = comp.competitors.find((c) => c.homeAway === "home");
				const awayComp = comp.competitors.find((c) => c.homeAway === "away");
				if (!homeComp || !awayComp) continue;

				// Match teams by slug or ILIKE name
				const homeTeamSlug = slugify(homeComp.team.displayName);
				const awayTeamSlug = slugify(awayComp.team.displayName);

				const { rows: homeTeams } = await client.query(
					"SELECT id FROM teams WHERE slug = $1 OR name ILIKE $2",
					[homeTeamSlug, `%${homeComp.team.displayName}%`],
				);
				const { rows: awayTeams } = await client.query(
					"SELECT id FROM teams WHERE slug = $1 OR name ILIKE $2",
					[awayTeamSlug, `%${awayComp.team.displayName}%`],
				);

				if (homeTeams.length === 0 || awayTeams.length === 0) {
					console.log(
						`  Skipping: team not found (${homeComp.team.displayName} vs ${awayComp.team.displayName})`,
					);
					totalSkipped++;
					continue;
				}

				// Look up stadium
				let stadiumId: string | null = null;
				if (comp.venue?.fullName) {
					const { rows: stadiums } = await client.query(
						"SELECT id FROM stadiums WHERE name ILIKE $1",
						[`%${comp.venue.fullName}%`],
					);
					stadiumId = stadiums[0]?.id || null;
				}

				// Map status and minute
				const status = mapStatus(comp.status.type.state);
				const minute =
					status === "live" ? parseMinute(comp.status.type.detail) : null;

				// Check if fixture exists using natural key
				const matchDateStr = event.date.split("T")[0];
				const homeScore = Number.parseInt(homeComp.score, 10) || null;
				const awayScore = Number.parseInt(awayComp.score, 10) || null;

				const { rows: existing } = await client.query(
					`SELECT id FROM fixtures
					 WHERE season_id = $1 AND home_team_id = $2 AND away_team_id = $3 AND match_date::date = $4::date`,
					[seasonId, homeTeams[0].id, awayTeams[0].id, matchDateStr],
				);

				let fixtureId: string;

				if (existing.length > 0) {
					// Update existing fixture
					await client.query(
						`UPDATE fixtures SET status = $1, home_score = $2, away_score = $3, minute = $4, updated_at = NOW()
						 WHERE id = $5`,
						[status, homeScore, awayScore, minute, existing[0].id],
					);
					fixtureId = existing[0].id;
				} else {
					// Insert new fixture
					const { rows: newFixture } = await client.query(
						`INSERT INTO fixtures (season_id, home_team_id, away_team_id, match_date, round, status, home_score, away_score, minute, stadium_id)
						 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
						 RETURNING id`,
						[
							seasonId,
							homeTeams[0].id,
							awayTeams[0].id,
							event.date,
							round,
							status,
							homeScore,
							awayScore,
							minute,
							stadiumId,
						],
					);
					fixtureId = newFixture[0].id;
				}

				totalInserted++;
				console.log(
					`  ${homeComp.team.displayName} vs ${awayComp.team.displayName} (${status})`,
				);

				// Insert match events (skip duplicates)
				if (comp.details) {
					for (const detail of comp.details) {
						const eventType = mapEventType(detail.type.text);
						if (!eventType) continue;

						const minuteValue = Math.floor(detail.clock.value / 60);
						const teamId =
							detail.team.id === homeComp.team.id
								? homeTeams[0].id
								: awayTeams[0].id;

						// Check if event already exists
						const { rows: existingEvent } = await client.query(
							`SELECT id FROM match_events
							 WHERE fixture_id = $1 AND team_id = $2 AND type = $3 AND minute = $4`,
							[fixtureId, teamId, eventType, minuteValue],
						);

						if (existingEvent.length === 0) {
							await client.query(
								`INSERT INTO match_events (fixture_id, team_id, type, minute)
								 VALUES ($1, $2, $3, $4)`,
								[fixtureId, teamId, eventType, minuteValue],
							);
						}
					}
				}
			}

			// Rate limiting: 500ms between dates
			await sleep(500);
		}

		console.log(`\n═══════════════════════════════════════════`);
		console.log(
			`  Sync complete — ${totalInserted} inserted/updated, ${totalSkipped} skipped`,
		);
		console.log(`═══════════════════════════════════════════`);
	} catch (error) {
		console.error("\n✗ Sync failed:", error);
		process.exit(1);
	} finally {
		client.release();
		await pool.end();
	}
}

syncFixtures();
