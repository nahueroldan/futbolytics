import { readFileSync } from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import type { PoolClient } from "pg";
import { z } from "zod";
import { getPool, withTransaction } from "./pipeline/lib/db";

const teamEntrySchema = z.object({
	slug: z.string().min(1),
	name: z.string().min(1),
	shortCode: z.string().min(1).max(10),
	espnId: z.string().min(1),
	promiedosId: z.string().min(1).nullable(),
});

export const teamMappingsSchema = z.object({
	teams: z.array(teamEntrySchema).min(1),
	/** Equipos fuera de la LPF vigente que cuentan en el historial de promedios. */
	historical: z.array(teamEntrySchema).default([]),
});
export type TeamMappings = z.infer<typeof teamMappingsSchema>;

export function loadTeamMappings(
	file = "db/seeds/team_mappings.json",
): TeamMappings {
	return teamMappingsSchema.parse(
		JSON.parse(readFileSync(path.resolve(file), "utf8")),
	);
}

/** Crea los equipos (por slug) y sus source_mappings. Idempotente. */
export async function seedMappings(
	client: PoolClient,
	data: Pick<TeamMappings, "teams"> & Partial<Pick<TeamMappings, "historical">>,
): Promise<{ teams: number; mappings: number }> {
	let mappings = 0;
	const all = [...data.teams, ...(data.historical ?? [])];
	for (const t of all) {
		const { rows } = await client.query(
			`INSERT INTO teams (slug, name, short_code, country_code)
			 VALUES ($1, $2, $3, 'AR')
			 ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, short_code = EXCLUDED.short_code
			 RETURNING id`,
			[t.slug, t.name, t.shortCode],
		);
		const teamId = rows[0].id as string;
		for (const [source, extId] of [
			["espn", t.espnId],
			["promiedos", t.promiedosId],
		] as const) {
			if (!extId) continue;
			// Un equipo tiene un solo mapping por fuente: si cambio el id, se reemplaza.
			await client.query(
				`DELETE FROM source_mappings
				  WHERE source = $1 AND entity_type = 'team' AND internal_id = $2 AND external_id <> $3`,
				[source, teamId, extId],
			);
			const res = await client.query(
				`INSERT INTO source_mappings (source, entity_type, external_id, internal_id)
				 VALUES ($1, 'team', $2, $3)
				 ON CONFLICT (source, entity_type, external_id)
				 DO UPDATE SET internal_id = EXCLUDED.internal_id
				 WHERE source_mappings.internal_id <> EXCLUDED.internal_id`,
				[source, extId, teamId],
			);
			mappings += res.rowCount ?? 0;
		}
	}
	return { teams: all.length, mappings };
}

async function main() {
	dotenv.config({ path: ".env.local", quiet: true });
	const pool = getPool();
	try {
		const r = await withTransaction(pool, (c) =>
			seedMappings(c, loadTeamMappings()),
		);
		console.log(
			`seed mappings ok: ${r.teams} equipos, ${r.mappings} mappings nuevos/cambiados`,
		);
	} finally {
		await pool.end();
	}
}

if (process.argv[1]?.endsWith("seed-mappings.ts")) {
	main().catch((e) => {
		console.error(e.message);
		process.exit(1);
	});
}
