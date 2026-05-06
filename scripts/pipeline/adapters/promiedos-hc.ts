import type { PoolClient } from "pg";
import { logSyncEnd, logSyncStart, withTransaction } from "../lib/db";
import { fetchJson, withRetry } from "../lib/retry";
import {
	insertMatchEvent,
	upsertFixture,
	upsertStandings,
	upsertTeam,
} from "../lib/upsert";

interface PromiedosResponse {
	TTL: number;
	league: { name: string; id: string };
	tables_groups: Array<{
		name: string;
		table: {
			columns: Array<{ key: string; title: string }>;
			rows: Array<{
				num: number;
				values: Array<{ key: string; value: string }>;
				entity: {
					type: number;
					object: {
						name: string;
						short_name: string;
						url_name: string;
						id: string;
						country_id: string;
					};
				};
			}>;
		};
		labels?: Array<{ name: string }>;
	}>;
	games: {
		filters: Array<{
			name: string;
			selected: boolean;
			games: Array<{
				id: string;
				winner: number;
				teams: Array<{
					name: string;
					short_name: string;
					url_name: string;
					id: string;
					goals?: Array<{
						player_name: string;
						player_sname: string;
						time: number;
					}>;
					red_cards: number;
				}>;
				scores: number[];
				status: { enum: number; name: string };
				start_time: string;
				stage_round_name?: string;
			}>;
		}>;
	};
	brackets?: {
		stages: Array<{
			name: string;
			groups: Array<{
				games: Array<{
					id: string;
					winner: number;
					teams: Array<{
						name: string;
						short_name: string;
						url_name: string;
						id: string;
						goals?: Array<{
							player_name: string;
							player_sname: string;
							time: number;
						}>;
					}>;
					scores: number[];
					status: { enum: number; name: string };
					start_time: string;
				}>;
			}>;
		}>;
	};
	players_statistics?: Record<
		string,
		{
			title: string;
			values: Array<{
				num: number;
				entity: {
					type: number;
					object: {
						name: string;
						sname: string;
						team_id: string;
					};
				};
				values: Array<{ key: string; value: string }>;
			}>;
		}
	>;
}

function parsePromiedosDate(dateStr: string): string {
	// "DD-MM-YYYY HH:MM" → "YYYY-MM-DDTHH:MM:00Z"
	const [datePart, timePart] = dateStr.split(" ");
	const [d, m, y] = datePart.split("-");
	return `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}T${timePart}:00Z`;
}

function mapStatus(enumVal: number): string {
	switch (enumVal) {
		case 1:
			return "scheduled";
		case 2:
			return "live";
		case 3:
			return "finished";
		default:
			return "scheduled";
	}
}

function getStatValue(
	values: Array<{ key: string; value: string }>,
	key: string,
): number {
	const found = values.find((v) => v.key === key);
	if (!found) return 0;
	// Handle "Goals" format: "19:7"
	if (key === "Goals") {
		const [gf] = found.value.split(":").map(Number);
		return gf || 0;
	}
	return parseInt(found.value, 10) || 0;
}

function getGoalsAgainst(
	values: Array<{ key: string; value: string }>,
): number {
	const found = values.find((v) => v.key === "Goals");
	if (!found) return 0;
	const parts = found.value.split(":").map(Number);
	return parts[1] || 0;
}

export async function syncPromiedosHC(
	client: PoolClient,
): Promise<{ inserted: number; updated: number }> {
	const syncId = await logSyncStart(client, "promiedos-hc");
	let inserted = 0;
	let updated = 0;

	try {
		await withTransaction(client, async () => {
			// Get current season
			const { rows: seasons } = await client.query(
				`SELECT id FROM seasons WHERE is_current = true AND league_id IN (
          SELECT id FROM leagues WHERE slug = 'liga-profesional'
        ) ORDER BY year_start DESC LIMIT 1`,
			);
			if (seasons.length === 0) throw new Error("No current season found");
			const seasonId = seasons[0].id;

			// Fetch data
			console.log("Fetching Liga Profesional...");
			const data = await withRetry("promiedos-hc", () =>
				fetchJson<PromiedosResponse>(
					"https://api.promiedos.com.ar/league/tables_and_fixtures/hc",
				),
			);

			// Process standings
			if (data.tables_groups) {
				for (const group of data.tables_groups) {
					const groupName = group.name || group.labels?.[0]?.name || "unknown";
					console.log(`Processing standings: ${groupName}`);

					if (!group.table?.rows) continue;

					for (const row of group.table.rows) {
						const team = row.entity.object;
						try {
							const teamId = await upsertTeam(
								client,
								team.id,
								team.name,
								team.short_name,
								team.url_name,
							);
							const pts = getStatValue(row.values, "Points");
							const pj = getStatValue(row.values, "GamePlayed");
							const pg = getStatValue(row.values, "GamesWon");
							const pe = getStatValue(row.values, "GamesEven");
							const pp = getStatValue(row.values, "GamesLost");
							const gf = getStatValue(row.values, "Goals");
							const ga = getGoalsAgainst(row.values);

							await upsertStandings(
								client,
								teamId,
								seasonId,
								groupName,
								pts,
								pj,
								pg,
								pe,
								pp,
								gf,
								ga,
							);
							updated++;
						} catch (_e: unknown) {
							const e = _e as Error;
							console.log(`  Skipping ${team.name}: ${e.message}`);
						}
					}
				}
			}

			// Process fixtures from games.filters
			if (data.games?.filters) {
				for (const filter of data.games.filters) {
					if (!filter.games) continue;

					for (const game of filter.games) {
						if (game.teams.length < 2) continue;

						const [home, away] = game.teams;
						try {
							const homeId = await upsertTeam(
								client,
								home.id,
								home.name,
								home.short_name,
								home.url_name,
							);
							const awayId = await upsertTeam(
								client,
								away.id,
								away.name,
								away.short_name,
								away.url_name,
							);

							const roundName = game.stage_round_name || filter.name;
							const roundNum = parseInt(roundName.replace(/\D/g, ""), 10) || 1;
							const date = parsePromiedosDate(game.start_time);
							const status = mapStatus(game.status.enum);
							const homeScore = game.scores?.[0] ?? null;
							const awayScore = game.scores?.[1] ?? null;

							const { id: fixtureId, isNew } = await upsertFixture(
								client,
								seasonId,
								homeId,
								awayId,
								date,
								roundNum,
								status,
								homeScore,
								awayScore,
							);

							if (isNew) inserted++;
							else updated++;

							// Insert match events (goals)
							if (home.goals) {
								for (const goal of home.goals) {
									await insertMatchEvent(
										client,
										fixtureId,
										homeId,
										"goal",
										Math.floor(goal.time),
										goal.player_name,
									);
								}
							}
							if (away.goals) {
								for (const goal of away.goals) {
									await insertMatchEvent(
										client,
										fixtureId,
										awayId,
										"goal",
										Math.floor(goal.time),
										goal.player_name,
									);
								}
							}
						} catch (_e: unknown) {
							const e = _e as Error;
							console.log(
								`  Skipping game ${home.name} vs ${away.name}: ${e.message}`,
							);
						}
					}
				}
			}

			// Process player statistics
			if (data.players_statistics) {
				const statTypeMap: Record<string, string> = {
					Goles: "goals",
					Asistencias: "assists",
					"Tarjetas Amarillas": "yellow_cards",
					"Tarjetas Rojas": "red_cards",
					"Barridas ganadas": "tackles",
				};

				for (const [tableName, table] of Object.entries(
					data.players_statistics,
				)) {
					const statType = statTypeMap[tableName];
					if (!statType || !table.values) continue;

					const { values } = table;

					for (const row of values) {
						const playerName = row.entity.object.name;
						const statValue = parseInt(row.values[0].value, 10) || 0;

						// Find player by name
						const { rows: players } = await client.query(
							`SELECT id FROM players WHERE name ILIKE $1 LIMIT 1`,
							[`%${playerName}%`],
						);

						if (players.length > 0) {
							await client.query(
								`INSERT INTO player_stats (player_id, season_id, stat_type, value)
                 VALUES ($1, $2, $3, $4)
                 ON CONFLICT (player_id, season_id, stat_type) DO UPDATE SET
                   value = EXCLUDED.value,
                   updated_at = now()`,
								[players[0].id, seasonId, statType, statValue],
							);

							// Map player to source_mappings if not already
							await client.query(
								`INSERT INTO source_mappings (source, entity_type, external_id, internal_id)
                 VALUES ('promiedos', 'player', $1, $2) ON CONFLICT DO NOTHING`,
								[`${row.entity.object.team_id}_${playerName}`, players[0].id],
							);
						}
					}
				}
			}
		});

		await logSyncEnd(client, syncId, "success", inserted, updated);
		console.log(`✅ promiedos-hc: ${inserted} inserted, ${updated} updated`);
		return { inserted, updated };
	} catch (error: unknown) {
		const err = error as Error;
		await logSyncEnd(client, syncId, "error", inserted, updated, err.message);
		console.error(`❌ promiedos-hc: ${err.message}`);
		throw error;
	}
}
