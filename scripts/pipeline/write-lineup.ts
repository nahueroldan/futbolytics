import { randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import type { LineupPlayer } from "./sources/espn-lineup";
import { playerSlug } from "./sources/roster-maps";

export interface LineupWriteOptions {
	/** `leagues.id`: acota el cierre de incidencias a la competencia. */
	leagueId: string;
	fixtureId: string;
	/** `teams.id` del equipo cuya alineacion se escribe. */
	teamId: string;
	/** Formacion ya validada (`4-2-3-1`). */
	formation: string;
}

export interface LineupWriteResult {
	/** `created`: alineacion nueva; `updated`: ya existia y ESPN la corrigio; `unchanged`: igual. */
	outcome: "created" | "updated" | "unchanged";
	/** Jugadores que no estaban en `players` y se crearon con lo minimo. */
	playersCreated: Array<{ externalId: string; name: string }>;
}

const SOURCE = "espn";

/** Columnas de `match_lineup_players` (sin las claves) en el orden de la firma. */
const SIGNATURE_COLUMNS = [
	"player_id",
	"is_starter",
	"formation_place",
	"position_code",
	"position_group",
	"shirt_number",
	"minutes",
	"subbed_in_minute",
	"subbed_out_minute",
	"goals",
	"assists",
	"yellow_cards",
	"red_cards",
	"shots",
	"shots_on_target",
	"fouls_committed",
	"fouls_suffered",
	"saves",
	"own_goals",
	"offsides",
] as const;

const signature = (rows: Array<Record<string, unknown>>): string =>
	JSON.stringify(
		rows
			.map((r) => SIGNATURE_COLUMNS.map((c) => r[c] ?? null))
			.sort((a, b) => String(a[0]).localeCompare(String(b[0]))),
	);

/**
 * Escribe la alineacion de UN equipo en UN partido. El llamador la ejecuta dentro
 * de una transaccion (`withTransaction`): o entra todo o nada. Idempotente:
 * repetirla con los mismos datos no escribe nada; si ESPN corrigio algo, se
 * reemplazan los jugadores de ese (partido, equipo).
 *
 * - Jugadores solo por `source_mappings` (`espn`, `player`); nunca por nombre.
 * - Si el jugador no existe (fichaje reciente, juvenil fuera del plantel de ESPN)
 *   se crea lo MINIMO: nombre, nombre corto, equipo, dorsal, grupo de posicion y
 *   slug (kebab + id de ESPN), mas su mapping. No se completa nada mas; el sync de
 *   plantel lo enriquece despues si aparece en un roster.
 * - Nunca modifica jugadores existentes ni `player_team_seasons`.
 */
export async function applyLineup(
	client: PoolClient,
	players: readonly LineupPlayer[],
	opts: LineupWriteOptions,
): Promise<LineupWriteResult> {
	const { fixtureId, teamId } = opts;
	const result: LineupWriteResult = {
		outcome: "unchanged",
		playersCreated: [],
	};

	// 1. Mapping existente por id de ESPN.
	const mapped = new Map<string, string>(
		(
			await client.query(
				`SELECT external_id, internal_id FROM source_mappings
				  WHERE source = $1 AND entity_type = 'player' AND external_id = ANY($2::text[])`,
				[SOURCE, players.map((p) => p.externalId)],
			)
		).rows.map((r) => [r.external_id as string, r.internal_id as string]),
	);

	// 2. Jugadores que no existen: se crean con lo minimo.
	const fresh = players.filter((p) => !mapped.has(p.externalId));
	if (fresh.length > 0) {
		const ids = fresh.map(() => randomUUID());
		await client.query(
			`INSERT INTO players (id, slug, team_id, name, short_name, shirt_number, "position")
			 SELECT * FROM unnest($1::uuid[], $2::text[], $3::uuid[], $4::text[], $5::text[], $6::int[], $7::text[])`,
			[
				ids,
				fresh.map((p) => playerSlug(p.name, p.externalId)),
				fresh.map(() => teamId),
				fresh.map((p) => p.name),
				fresh.map((p) => p.shortName),
				fresh.map((p) => p.shirtNumber),
				fresh.map((p) => p.positionGroup),
			],
		);
		await client.query(
			`INSERT INTO source_mappings (source, entity_type, external_id, internal_id)
			 SELECT $1, 'player', * FROM unnest($2::text[], $3::uuid[])`,
			[SOURCE, fresh.map((p) => p.externalId), ids],
		);
		fresh.forEach((p, i) => {
			mapped.set(p.externalId, ids[i]);
			result.playersCreated.push({ externalId: p.externalId, name: p.name });
		});
	}

	const rows = players.map((p) => ({
		player_id: mapped.get(p.externalId) as string,
		is_starter: p.isStarter,
		formation_place: p.isStarter ? p.formationPlace : null,
		position_code: p.positionCode,
		position_group: p.positionGroup,
		shirt_number: p.shirtNumber,
		minutes: p.minutes,
		subbed_in_minute: p.subbedInMinute,
		subbed_out_minute: p.subbedOutMinute,
		goals: p.stats.goals,
		assists: p.stats.assists,
		yellow_cards: p.stats.yellowCards,
		red_cards: p.stats.redCards,
		shots: p.stats.shots,
		shots_on_target: p.stats.shotsOnTarget,
		fouls_committed: p.stats.foulsCommitted,
		fouls_suffered: p.stats.foulsSuffered,
		saves: p.stats.saves,
		own_goals: p.stats.ownGoals,
		offsides: p.stats.offsides,
	}));

	// 3. Estado actual: si ya es identico no se escribe nada.
	const header = await client.query(
		`SELECT formation FROM match_lineups WHERE fixture_id = $1 AND team_id = $2`,
		[fixtureId, teamId],
	);
	const existing = header.rows.length > 0;
	if (existing) {
		const current = await client.query(
			`SELECT ${SIGNATURE_COLUMNS.join(", ")} FROM match_lineup_players
			  WHERE fixture_id = $1 AND team_id = $2`,
			[fixtureId, teamId],
		);
		if (
			header.rows[0].formation === opts.formation &&
			signature(current.rows) === signature(rows)
		)
			return result;
	}

	// 4. Cabecera + reemplazo de los jugadores de este (partido, equipo). Borrar y
	// reinsertar evita choques transitorios del indice unico de formation_place
	// cuando ESPN corrige un cambio de lugares.
	await client.query(
		`INSERT INTO match_lineups (fixture_id, team_id, formation)
		 VALUES ($1, $2, $3)
		 ON CONFLICT (fixture_id, team_id) DO UPDATE
		    SET formation = EXCLUDED.formation, updated_at = now()`,
		[fixtureId, teamId, opts.formation],
	);
	await client.query(
		`DELETE FROM match_lineup_players WHERE fixture_id = $1 AND team_id = $2`,
		[fixtureId, teamId],
	);
	await client.query(
		`INSERT INTO match_lineup_players
		        (fixture_id, team_id, player_id, is_starter, formation_place, position_code,
		         position_group, shirt_number, minutes, subbed_in_minute, subbed_out_minute,
		         goals, assists, yellow_cards, red_cards, shots, shots_on_target,
		         fouls_committed, fouls_suffered, saves, own_goals, offsides)
		 SELECT $1::uuid, $2::uuid, * FROM unnest(
		        $3::uuid[], $4::boolean[], $5::int[], $6::text[], $7::text[], $8::int[],
		        $9::int[], $10::int[], $11::int[], $12::int[], $13::int[], $14::int[],
		        $15::int[], $16::int[], $17::int[], $18::int[], $19::int[], $20::int[],
		        $21::int[], $22::int[])`,
		[fixtureId, teamId, ...SIGNATURE_COLUMNS.map((c) => rows.map((r) => r[c]))],
	);
	result.outcome = existing ? "updated" : "created";
	return result;
}
