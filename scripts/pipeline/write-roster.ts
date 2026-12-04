import { randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import type { RosterPlayer } from "./sources/espn-roster";
import { playerSlug } from "./sources/roster-maps";

export interface RosterWriteOptions {
	/** `leagues.id`: acota el cierre de incidencias a la competencia. */
	leagueId: string;
	/** `seasons.id` de la temporada actual de la competencia. */
	seasonId: string;
	/** `teams.id` del equipo cuyo plantel se escribe. */
	teamId: string;
	/** Id de ESPN del equipo (entidad de las incidencias). */
	teamExtId: string;
	/** `YYYY-MM-DD`: `left_date` de las bajas. */
	today: string;
}

export interface RosterWriteResult {
	/** Jugadores nuevos (fila en `players` + mapping). */
	playersInserted: number;
	/** Jugadores existentes con algun dato distinto. */
	playersUpdated: number;
	/** Filas nuevas de `player_team_seasons`. */
	seasonRowsInserted: number;
	seasonRowsUpdated: number;
	/** Jugadores que ya no figuran en el plantel (`is_current = false`). */
	left: number;
	/** Jugadores que figuraban en otro equipo de la misma temporada (pase interno). */
	moved: number;
}

const SOURCE = "espn";

/**
 * Escribe el plantel de UN equipo. El llamador la ejecuta dentro de una transaccion
 * (`withTransaction`): o entra todo el equipo o nada. Idempotente: repetirla con el
 * mismo roster no cambia nada (los UPDATE solo tocan filas con datos distintos).
 *
 * - Jugadores solo por `source_mappings` (`espn`, `player`); nunca por nombre.
 * - Un dato que ESPN no informa (dorsal, nacimiento, altura, peso, nacionalidad,
 *   posicion) NO pisa lo guardado.
 * - `players.team_id` pasa a este equipo (equipo actual); el slug se calcula al
 *   crear y no cambia despues.
 * - Los que ya no figuran quedan `is_current = false` con `left_date` (no se borran).
 */
export async function applyRoster(
	client: PoolClient,
	players: readonly RosterPlayer[],
	opts: RosterWriteOptions,
): Promise<RosterWriteResult> {
	const result: RosterWriteResult = {
		playersInserted: 0,
		playersUpdated: 0,
		seasonRowsInserted: 0,
		seasonRowsUpdated: 0,
		left: 0,
		moved: 0,
	};
	const { teamId, seasonId, today } = opts;

	// Paises que aparecen: se crean si faltan (players.nationality tiene FK).
	const countries = new Map(
		players.flatMap((p) =>
			p.country ? [[p.country.code, p.country.name]] : [],
		),
	);
	if (countries.size > 0)
		await client.query(
			`INSERT INTO countries (code, name)
			 SELECT * FROM unnest($1::text[], $2::text[])
			 ON CONFLICT (code) DO NOTHING`,
			[[...countries.keys()], [...countries.values()]],
		);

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

	// 2. Altas.
	const fresh = players.filter((p) => !mapped.has(p.externalId));
	const freshIds = fresh.map(() => randomUUID());
	if (fresh.length > 0) {
		const ins = await client.query(
			`INSERT INTO players (id, slug, team_id, name, short_name, shirt_number,
			                      date_of_birth, nationality, height_cm, weight_kg, "position")
			 SELECT v.id, v.slug, $1::uuid, v.name, v.short_name, v.shirt, v.dob::date,
			        COALESCE(v.nat, 'AR'), v.height, v.weight, v.pos
			   FROM unnest($2::uuid[], $3::text[], $4::text[], $5::text[], $6::int[],
			               $7::text[], $8::text[], $9::int[], $10::int[], $11::text[])
			        AS v(id, slug, name, short_name, shirt, dob, nat, height, weight, pos)`,
			[
				teamId,
				freshIds,
				fresh.map((p) => playerSlug(p.name, p.externalId)),
				fresh.map((p) => p.name),
				fresh.map((p) => p.shortName),
				fresh.map((p) => p.shirtNumber),
				fresh.map((p) => p.dateOfBirth),
				fresh.map((p) => p.country?.code ?? null),
				fresh.map((p) => p.heightCm),
				fresh.map((p) => p.weightKg),
				fresh.map((p) => p.position),
			],
		);
		result.playersInserted = ins.rowCount ?? 0;
		await client.query(
			`INSERT INTO source_mappings (source, entity_type, external_id, internal_id)
			 SELECT $1, 'player', * FROM unnest($2::text[], $3::uuid[])`,
			[SOURCE, fresh.map((p) => p.externalId), freshIds],
		);
		fresh.forEach((p, i) => {
			mapped.set(p.externalId, freshIds[i]);
		});
	}

	// 3. Actualizaciones: solo filas con algun dato distinto (no toca updated_at en vano).
	const existing = players.filter((p) => !fresh.includes(p));
	if (existing.length > 0) {
		const upd = await client.query(
			`UPDATE players p
			    SET team_id = $1::uuid,
			        name = v.name,
			        short_name = COALESCE(v.short_name, p.short_name),
			        shirt_number = COALESCE(v.shirt, p.shirt_number),
			        date_of_birth = COALESCE(v.dob::date, p.date_of_birth),
			        nationality = COALESCE(v.nat, p.nationality),
			        height_cm = COALESCE(v.height, p.height_cm),
			        weight_kg = COALESCE(v.weight, p.weight_kg),
			        "position" = COALESCE(v.pos, p."position")
			   FROM unnest($2::uuid[], $3::text[], $4::text[], $5::int[], $6::text[],
			               $7::text[], $8::int[], $9::int[], $10::text[])
			        AS v(id, name, short_name, shirt, dob, nat, height, weight, pos)
			  WHERE p.id = v.id
			    AND (p.team_id, p.name, p.short_name, p.shirt_number, p.date_of_birth,
			         p.nationality, p.height_cm, p.weight_kg, p."position")
			        IS DISTINCT FROM
			        ($1::uuid, v.name, COALESCE(v.short_name, p.short_name),
			         COALESCE(v.shirt, p.shirt_number), COALESCE(v.dob::date, p.date_of_birth),
			         COALESCE(v.nat, p.nationality), COALESCE(v.height, p.height_cm),
			         COALESCE(v.weight, p.weight_kg), COALESCE(v.pos, p."position"))`,
			[
				teamId,
				existing.map((p) => mapped.get(p.externalId)),
				existing.map((p) => p.name),
				existing.map((p) => p.shortName),
				existing.map((p) => p.shirtNumber),
				existing.map((p) => p.dateOfBirth),
				existing.map((p) => p.country?.code ?? null),
				existing.map((p) => p.heightCm),
				existing.map((p) => p.weightKg),
				existing.map((p) => p.position),
			],
		);
		result.playersUpdated = upd.rowCount ?? 0;
	}

	// 4. Plantel de la temporada actual. `xmax = 0` distingue la fila insertada.
	const playerIds = players.map((p) => mapped.get(p.externalId) as string);
	const pts = await client.query(
		`INSERT INTO player_team_seasons AS t
		        (player_id, team_id, season_id, shirt_number, position_code, is_current, left_date)
		 SELECT v.id, $1::uuid, $2::uuid, v.shirt, v.pos, true, NULL
		   FROM unnest($3::uuid[], $4::int[], $5::text[]) AS v(id, shirt, pos)
		 ON CONFLICT (player_id, team_id, season_id) DO UPDATE
		    SET shirt_number = COALESCE(EXCLUDED.shirt_number, t.shirt_number),
		        position_code = COALESCE(EXCLUDED.position_code, t.position_code),
		        is_current = true,
		        left_date = NULL
		  WHERE (t.shirt_number, t.position_code, t.is_current, t.left_date)
		        IS DISTINCT FROM
		        (COALESCE(EXCLUDED.shirt_number, t.shirt_number),
		         COALESCE(EXCLUDED.position_code, t.position_code), true, NULL::date)
		 RETURNING (xmax = 0) AS inserted`,
		[
			teamId,
			seasonId,
			playerIds,
			players.map((p) => p.shirtNumber),
			players.map((p) => p.position),
		],
	);
	for (const r of pts.rows)
		if (r.inserted) result.seasonRowsInserted++;
		else result.seasonRowsUpdated++;

	// 5. Bajas de este equipo en la temporada actual.
	const left = await client.query(
		`UPDATE player_team_seasons
		    SET is_current = false, left_date = $3::date
		  WHERE team_id = $1 AND season_id = $2 AND is_current
		    AND player_id <> ALL($4::uuid[])`,
		[teamId, seasonId, today, playerIds],
	);
	result.left = left.rowCount ?? 0;

	// 6. Pase interno: si figuraba en otro equipo de la temporada, ya no es plantel de ese.
	const moved = await client.query(
		`UPDATE player_team_seasons
		    SET is_current = false, left_date = $3::date
		  WHERE season_id = $2 AND team_id <> $1 AND is_current
		    AND player_id = ANY($4::uuid[])`,
		[teamId, seasonId, today, playerIds],
	);
	result.moved = moved.rowCount ?? 0;

	// El equipo ya esta bien: se cierra su incidencia de plantel invalido.
	await client.query(
		`UPDATE data_quality_issues SET resolved_at = now()
		  WHERE kind = 'roster_invalid' AND source = $1 AND entity_type = 'team'
		    AND entity_id = $2 AND league_id = $3 AND resolved_at IS NULL`,
		[SOURCE, opts.teamExtId, opts.leagueId],
	);
	return result;
}
