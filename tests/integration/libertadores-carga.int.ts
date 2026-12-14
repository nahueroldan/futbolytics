import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { withTransaction } from "../../scripts/pipeline/lib/db";
import { HttpClient } from "../../scripts/pipeline/lib/http";
import { CONMEBOL_LIBERTADORES } from "../../scripts/pipeline/profiles";
import {
	parseArgs,
	type RunDeps,
	runProfiles,
	selectProfiles,
} from "../../scripts/pipeline/run";
import {
	normalizeScoreboard,
	normalizeStandings,
} from "../../scripts/pipeline/sources/espn";
import {
	espnScoreboardSchema,
	espnStandingsSchema,
} from "../../scripts/pipeline/sources/espn.schema";
import type {
	SourceAdapter,
	SourceName,
	SourceSnapshot,
} from "../../scripts/pipeline/sources/types";
import {
	loadTeamMappings,
	seedMappings,
	selectMappingFiles,
} from "../../scripts/seed-mappings";
import { fullSnapshot } from "../helpers/snapshot";
import { loadFixture } from "../unit/pipeline/helpers";
import { createTestDb, DB_URL, leagueIdOf, type TestDb } from "./db-helper";

function libertadoresSnapshot(): SourceSnapshot {
	const warnings: string[] = [];
	return {
		source: "espn",
		fetchedAt: "2026-12-06T12:00:00.000Z",
		fixtures: normalizeScoreboard(
			espnScoreboardSchema.parse(
				loadFixture("espn-libertadores-scoreboard-2026.json"),
			),
			warnings,
			CONMEBOL_LIBERTADORES,
		),
		standings: normalizeStandings(
			espnStandingsSchema.parse(
				loadFixture("espn-libertadores-standings-2026.json"),
			),
			"grupos",
		),
		relegation: [],
		warnings,
		raw: [],
	};
}

const adapter = (name: SourceName, snap: SourceSnapshot): SourceAdapter => ({
	name,
	capabilities: {
		fixtures: true,
		standings: true,
		groups: true,
		relegation: false,
		kickoffIsUtc: true,
	},
	fetchSnapshot: async () => snap,
});

/**
 * Recorrido que sigue produccion (sync.yml, workflow_dispatch): 1) seed de mappings
 * solo de la Libertadores, 2) backfill con `--competition=conmebol/libertadores`,
 * 3) verificacion de conteos e incidencias. La base parte como la de prod: LPF
 * cargada, Libertadores solo con los datos de referencia de la migracion.
 */
describe.skipIf(!DB_URL)(
	"Libertadores: carga en produccion via Actions",
	() => {
		let db: TestDb;
		const q = (sql: string, params: unknown[] = []) =>
			db.pool.query(sql, params);
		const count = async (sql: string, params: unknown[] = []) =>
			Number((await q(sql, params)).rows[0].count);
		const deps = (): RunDeps => ({
			pool: db.pool,
			http: new HttpClient(),
			adapters: {
				promiedos: adapter("promiedos", {
					...fullSnapshot("promiedos"),
					fixtures: [],
					standings: [],
				}),
				espn: adapter("espn", libertadoresSnapshot()),
			},
			env: { SOURCE_PROMIEDOS_ENABLED: "false" },
			now: () => new Date("2026-12-06T12:00:00Z"),
			log: () => undefined,
			artifactsDir: `${process.env.TMPDIR ?? "/tmp"}/futbolytics-test-artifacts`,
		});
		const seedLibertadores = () =>
			withTransaction(db.pool, async (c) => {
				let teams = 0;
				let mappings = 0;
				for (const file of selectMappingFiles([
					"--competition=conmebol/libertadores",
				])) {
					const r = await seedMappings(c, loadTeamMappings(file));
					teams += r.teams;
					mappings += r.mappings;
				}
				return { teams, mappings };
			});
		const backfill = async () => {
			const { competition, ...opts } = parseArgs([
				"--mode=backfill",
				"--competition=conmebol/libertadores",
			]);
			return runProfiles(opts, deps(), selectProfiles(competition));
		};
		const argentineTeams = async () =>
			(
				await q(
					`SELECT t.* FROM teams t WHERE t.country_code = 'AR' ORDER BY t.slug`,
				)
			).rows;
		const teamMappingCount = () =>
			count(`SELECT count(*) FROM source_mappings WHERE entity_type = 'team'`);

		beforeAll(async () => {
			db = await createTestDb();
		});
		afterAll(async () => {
			await db?.drop();
		});

		it("seed solo de la Libertadores: carga los 40 clubes y no toca los de la LPF; repetirlo es no-op", async () => {
			const lpfTeams = await argentineTeams();
			expect(lpfTeams).toHaveLength(32); // 30 vigentes + 2 historicos de promedios
			const mappingsBefore = await teamMappingCount();
			const first = await seedLibertadores();
			expect(first.teams).toBe(40);
			expect(first.mappings).toBe(40);
			expect(await argentineTeams()).toEqual(lpfTeams);
			expect(await teamMappingCount()).toBe(mappingsBefore + 40);
			const again = await seedLibertadores();
			expect(again.mappings).toBe(0);
			expect(await teamMappingCount()).toBe(mappingsBefore + 40);
		});

		it("backfill de la Libertadores: carga 155 partidos, 47 equipos y sin incidencias; repetirlo es no-op", async () => {
			const lib = await leagueIdOf(db.pool, "conmebol-libertadores");
			const first = await backfill();
			expect(first.exitCode).toBe(0);
			expect(first.outcomes).toHaveLength(1);
			expect(first.outcomes[0]).toMatchObject({
				status: "success",
				competition: "conmebol/libertadores",
				sourceUsed: "espn",
			});
			expect(
				await count(
					`SELECT count(*) FROM fixtures f JOIN seasons s ON s.id = f.season_id WHERE s.league_id = $1`,
					[lib],
				),
			).toBe(155);
			expect(
				await count(
					`SELECT count(*) FROM season_teams st JOIN seasons s ON s.id = st.season_id WHERE s.league_id = $1`,
					[lib],
				),
			).toBe(47);
			expect(
				await count(
					`SELECT count(*) FROM data_quality_issues WHERE league_id = $1 AND resolved_at IS NULL`,
					[lib],
				),
			).toBe(0);

			const before = (await q(`SELECT * FROM fixtures ORDER BY id`)).rows;
			const second = await backfill();
			expect(second.exitCode).toBe(0);
			expect(second.outcomes[0]).toMatchObject({ inserted: 0, updated: 0 });
			expect((await q(`SELECT * FROM fixtures ORDER BY id`)).rows).toEqual(
				before,
			);
		});
	},
);
