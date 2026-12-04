import { randomBytes } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { Pool } from "pg";
import { withTransaction } from "../../scripts/pipeline/lib/db";
import { loadTeamMappings, seedMappings } from "../../scripts/seed-mappings";

/**
 * Los tests de integracion exigen una URL EXPLICITA (`TEST_DATABASE_URL`): nunca
 * usan `.env.local` ni `DATABASE_URL_UNPOOLED` por defecto, para no tocar la base
 * real por accidente. Sin ella se omiten. Crean y borran un schema `test_<random>`.
 */
export const DB_URL = process.env.TEST_DATABASE_URL;
if (!DB_URL)
	console.warn(
		"[integration] TEST_DATABASE_URL no definida: se omiten los tests de integracion (ver README).",
	);

export interface TestDb {
	pool: Pool;
	schema: string;
	drop(): Promise<void>;
}

/** Crea un schema `test_<random>` con las migraciones + seeds de fases y equipos. */
export async function createTestDb(): Promise<TestDb> {
	if (!DB_URL) throw new Error("TEST_DATABASE_URL requerida");
	const schema = `test_${randomBytes(6).toString("hex")}`;
	const admin = new Pool({ connectionString: DB_URL, max: 1 });
	await admin.query(`CREATE SCHEMA ${schema}`);
	const pool = new Pool({
		connectionString: DB_URL,
		max: 2,
		options: `-c search_path=${schema}`,
	});
	try {
		const dir = path.resolve("db/migrations");
		for (const file of readdirSync(dir)
			.filter((f) => f.endsWith(".sql"))
			.sort()) {
			const sql = readFileSync(path.join(dir, file), "utf8");
			const up = sql.split("-- migrate:up")[1].split("-- migrate:down")[0];
			await pool.query(up.replaceAll("public.", `${schema}.`));
		}
		await pool.query(
			readFileSync(path.resolve("db/seeds/lpf-phases.sql"), "utf8"),
		);
		await pool.query(
			readFileSync(path.resolve("db/seeds/positions.sql"), "utf8"),
		);
		await withTransaction(pool, (c) => seedMappings(c, loadTeamMappings()));
	} catch (e) {
		await admin.query(`DROP SCHEMA ${schema} CASCADE`);
		await pool.end();
		await admin.end();
		throw e;
	}
	return {
		pool,
		schema,
		async drop() {
			await pool.end();
			await admin.query(`DROP SCHEMA ${schema} CASCADE`);
			await admin.end();
		},
	};
}

/** Copia los mappings de equipo ESPN como mappings `promiedos` (ids `pm-<slug>`). */
export async function addPromiedosMappings(pool: Pool): Promise<void> {
	for (const t of loadTeamMappings().teams)
		await pool.query(
			`INSERT INTO source_mappings (source, entity_type, external_id, internal_id)
			 SELECT 'promiedos', 'team', $1, internal_id FROM source_mappings
			  WHERE source = 'espn' AND entity_type = 'team' AND external_id = $2`,
			[`pm-${t.slug}`, t.espnId],
		);
}

/** `leagues.id` de una liga por slug (por defecto la Liga Profesional). */
export async function leagueIdOf(
	pool: Pool,
	slug = "liga-profesional",
): Promise<string> {
	const { rows } = await pool.query(`SELECT id FROM leagues WHERE slug = $1`, [
		slug,
	]);
	if (rows.length === 0) throw new Error(`no existe la liga ${slug}`);
	return rows[0].id as string;
}
