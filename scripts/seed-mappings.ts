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
	/**
	 * Pais del club (ISO 3166-1 alfa-2). Ausente = Argentina (los equipos de la
	 * Liga Profesional); `null` = pais no verificado (queda NULL en la base).
	 */
	countryCode: z.string().length(2).nullable().optional(),
});

export const teamMappingsSchema = z.object({
	teams: z.array(teamEntrySchema).min(1),
	/** Equipos fuera de la LPF vigente que cuentan en el historial de promedios. */
	historical: z.array(teamEntrySchema).default([]),
	/** Paises que deben existir en `countries` (FK de `teams.country_code`): codigo -> nombre. */
	countries: z.record(z.string().length(2), z.string().min(1)).optional(),
});
export type TeamMappings = z.infer<typeof teamMappingsSchema>;

/**
 * Archivos de equipos que carga `npm run db:seed:mappings`. El primero es la Liga
 * Profesional (el que usan los tests y las fixtures por defecto); el segundo suma
 * los clubes no argentinos de la Copa Libertadores (los argentinos ya estan en el
 * primero); el tercero, los clubes de las competencias argentinas de ESPN fuera de la
 * LPF (Primera Nacional, Primera B, Copa Argentina). Se mantienen separados para que `loadTeamMappings()` siga siendo "los
 * 30 equipos de la LPF".
 */
export const TEAM_MAPPING_FILES = [
	"db/seeds/team_mappings.json",
	"db/seeds/team_mappings_conmebol.json",
	"db/seeds/team_mappings_argentina.json",
] as const;

/**
 * Archivo de equipos por competencia (`--competition=<clave de catalogo>`): permite
 * cargar solo los clubes de una competencia sin volver a tocar los de las demas
 * (p. ej. la Libertadores en produccion sin re-escribir los 30 de la LPF).
 */
export const COMPETITION_MAPPING_FILES: Record<string, readonly string[]> = {
	"ar/liga-profesional": ["db/seeds/team_mappings.json"],
	"conmebol/libertadores": ["db/seeds/team_mappings_conmebol.json"],
	// Las cinco competencias argentinas nuevas comparten un archivo (los clubes de
	// Primera Nacional, Primera B y Copa Argentina); la Supercopa y el Trofeo solo
	// usan clubes de la LPF, ya cargados, pero aceptan la clave igual.
	"ar/primera-nacional": ["db/seeds/team_mappings_argentina.json"],
	"ar/primera-b": ["db/seeds/team_mappings_argentina.json"],
	"ar/copa-argentina": ["db/seeds/team_mappings_argentina.json"],
	"ar/supercopa-argentina": ["db/seeds/team_mappings_argentina.json"],
	"ar/trofeo-de-campeones": ["db/seeds/team_mappings_argentina.json"],
};

/** Archivos a cargar segun `--competition=...`; sin el flag, todos (`db:seed`). */
export function selectMappingFiles(argv: string[]): readonly string[] {
	const arg = argv.find((a) => a.startsWith("--competition="));
	if (arg === undefined) return TEAM_MAPPING_FILES;
	const key = arg.slice("--competition=".length);
	const files = COMPETITION_MAPPING_FILES[key];
	if (!files)
		throw new Error(
			`--competition invalida: ${key} (${Object.keys(COMPETITION_MAPPING_FILES).join("|")})`,
		);
	return files;
}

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
	data: Pick<TeamMappings, "teams"> &
		Partial<Pick<TeamMappings, "historical" | "countries">>,
): Promise<{ teams: number; mappings: number }> {
	let mappings = 0;
	for (const [code, name] of Object.entries(data.countries ?? {}))
		await client.query(
			`INSERT INTO countries (code, name) VALUES ($1, $2) ON CONFLICT (code) DO NOTHING`,
			[code, name],
		);
	const all = [...data.teams, ...(data.historical ?? [])];
	for (const t of all) {
		// Sin `countryCode` el equipo es argentino (Liga Profesional); `null` = sin verificar.
		const country = t.countryCode === undefined ? "AR" : t.countryCode;
		// Un pais ya guardado no se pisa; solo se completa si estaba en NULL.
		const { rows } = await client.query(
			`INSERT INTO teams (slug, name, short_code, country_code)
			 VALUES ($1, $2, $3, $4)
			 ON CONFLICT (slug) DO UPDATE
			   SET name = EXCLUDED.name, short_code = EXCLUDED.short_code,
			       country_code = COALESCE(teams.country_code, EXCLUDED.country_code)
			 RETURNING id`,
			[t.slug, t.name, t.shortCode, country],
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
		for (const file of selectMappingFiles(process.argv.slice(2))) {
			const r = await withTransaction(pool, (c) =>
				seedMappings(c, loadTeamMappings(file)),
			);
			console.log(
				`seed mappings ok (${file}): ${r.teams} equipos, ${r.mappings} mappings nuevos/cambiados`,
			);
		}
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
