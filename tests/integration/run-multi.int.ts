import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { HttpClient } from "../../scripts/pipeline/lib/http";
import { AR_LIGA_PROFESIONAL } from "../../scripts/pipeline/profiles";
import type { CompetitionProfile } from "../../scripts/pipeline/profiles/types";
import {
	isPromiedosPersistentlyDown,
	type RunDeps,
	runProfiles,
	runSync,
} from "../../scripts/pipeline/run";
import {
	type SourceAdapter,
	SourceError,
	type SourceName,
} from "../../scripts/pipeline/sources/types";
import { fullSnapshot } from "../helpers/snapshot";
import { createTestDb, DB_URL, leagueIdOf, type TestDb } from "./db-helper";

const okAdapter = (name: SourceName): SourceAdapter => ({
	name,
	capabilities: {
		fixtures: true,
		standings: true,
		groups: true,
		relegation: false,
		kickoffIsUtc: true,
	},
	fetchSnapshot: async () => fullSnapshot(name),
});
const failingAdapter = (name: SourceName): SourceAdapter => ({
	...okAdapter(name),
	fetchSnapshot: async () => {
		throw new SourceError("schema_error", "no valida", name, { raw: true }, [
			"league: requerido",
		]);
	},
});

/** Liga falsa de otro ambito, con las mismas fases, para probar el aislamiento entre ligas. */
const FAKE_PROFILE: CompetitionProfile = {
	...AR_LIGA_PROFESIONAL,
	key: "zz/liga-falsa",
	scope: "zz",
	leagueSlug: "liga-falsa",
	syncSource: "falsa",
};

describe.skipIf(!DB_URL)("pipeline con dos ligas en la misma base", () => {
	let db: TestDb;
	let lpfId: string;
	let fakeId: string;
	let issueEntity: string;
	const NOW = new Date("2026-11-25T12:00:00Z");
	// Promiedos desactivado: ESPN es la fuente primaria (crea y concilia).
	const deps = (adapters: Record<SourceName, SourceAdapter>): RunDeps => ({
		pool: db.pool,
		http: new HttpClient(),
		adapters,
		env: { SOURCE_PROMIEDOS_ENABLED: "false" },
		now: () => NOW,
		log: () => undefined,
		artifactsDir: `${process.env.TMPDIR ?? "/tmp"}/futbolytics-test-artifacts`,
	});
	const count = async (sql: string, params: unknown[] = []) =>
		Number((await db.pool.query(sql, params)).rows[0].count);
	const seasonOf = async (leagueId: string) =>
		(
			await db.pool.query(
				`SELECT id FROM seasons WHERE league_id = $1 AND year_start = 2026`,
				[leagueId],
			)
		).rows[0].id as string;
	const fixturesOf = (leagueId: string) =>
		count(
			`SELECT count(*) FROM fixtures f JOIN seasons s ON s.id = f.season_id WHERE s.league_id = $1`,
			[leagueId],
		);
	/** Todo lo que la liga falsa tiene en la base, para comparar antes y despues. */
	const fakeState = async () => ({
		syncLog: (
			await db.pool.query(
				`SELECT * FROM sync_log WHERE league_id = $1 ORDER BY id`,
				[fakeId],
			)
		).rows,
		fixtures: (
			await db.pool.query(
				`SELECT f.* FROM fixtures f JOIN seasons s ON s.id = f.season_id WHERE s.league_id = $1 ORDER BY f.id`,
				[fakeId],
			)
		).rows,
		issues: (
			await db.pool.query(
				`SELECT * FROM data_quality_issues WHERE league_id = $1 ORDER BY id`,
				[fakeId],
			)
		).rows,
		seasonTeams: await count(
			`SELECT count(*) FROM season_teams WHERE season_id = $1`,
			[await seasonOf(fakeId)],
		),
	});

	beforeAll(async () => {
		db = await createTestDb();
		lpfId = await leagueIdOf(db.pool);
		await db.pool.query(
			`INSERT INTO leagues (slug, country_code, tier, type, scope) VALUES ('liga-falsa', 'AR', 1, 'league', 'zz')`,
		);
		fakeId = await leagueIdOf(db.pool, "liga-falsa");
		await db.pool.query(
			`INSERT INTO seasons (league_id, name, year_start, year_end, is_current)
			 VALUES ($1, '2026', 2026, 2026, true)`,
			[fakeId],
		);
		await db.pool.query(
			`INSERT INTO season_phases (season_id, slug, name, kind)
			 SELECT s.id, v.slug, v.slug, 'regular'
			   FROM seasons s CROSS JOIN (VALUES ('apertura'), ('clausura')) AS v(slug)
			  WHERE s.league_id = $1`,
			[fakeId],
		);
		await db.pool.query(
			`UPDATE seasons SET is_current = true WHERE name = '2026' AND league_id = $1`,
			[lpfId],
		);
		const teams = (
			await db.pool.query(
				`SELECT internal_id FROM source_mappings WHERE source = 'espn' AND entity_type = 'team' ORDER BY external_id LIMIT 2`,
			)
		).rows.map((r) => r.internal_id as string);
		await db.pool.query(
			`INSERT INTO fixtures (season_id, phase_id, home_team_id, away_team_id, match_date, round, status)
			 SELECT s.id, p.id, $2, $3, '2026-11-25T11:00:00Z', 1, 'scheduled'
			   FROM seasons s JOIN season_phases p ON p.season_id = s.id AND p.slug = 'apertura'
			  WHERE s.league_id = $1`,
			[fakeId, teams[0], teams[1]],
		);
		// Tres corridas previas de la liga falsa con ESPN: su racha seria "persistente".
		for (let i = 1; i <= 3; i++)
			await db.pool.query(
				`INSERT INTO sync_log (source, status, mode, source_used, started_at, league_id)
				 VALUES ('falsa', 'success', 'full', 'espn', now() - ($1 || ' hours')::interval, $2)`,
				[String(i), fakeId],
			);
		// Incidencia abierta de la liga falsa con la MISMA clave que generara la LPF.
		const first = fullSnapshot("espn").standings[0].teamExtId;
		const teamId = (
			await db.pool.query(
				`SELECT internal_id FROM source_mappings WHERE source = 'espn' AND entity_type = 'team' AND external_id = $1`,
				[first],
			)
		).rows[0].internal_id as string;
		issueEntity = `apertura:${teamId}`;
		await db.pool.query(
			`INSERT INTO data_quality_issues (kind, entity_type, entity_id, source, details, league_id)
			 VALUES ('standings_mismatch', 'team', $1, 'espn', '{}'::jsonb, $2)`,
			[issueEntity, fakeId],
		);
	});
	afterAll(async () => {
		await db?.drop();
	});

	it("la LPF no lee ni modifica sync_log, fixtures ni incidencias de la otra liga", async () => {
		const before = await fakeState();
		expect(before.issues).toHaveLength(1);
		expect(before.fixtures).toHaveLength(1);

		const dirty = okAdapter("espn");
		dirty.fetchSnapshot = async () => {
			const snap = fullSnapshot("espn");
			snap.standings[0].points += 3;
			return snap;
		};
		const bad = await runSync(
			{ mode: "full", profile: AR_LIGA_PROFESIONAL },
			deps({ promiedos: failingAdapter("promiedos"), espn: dirty }),
		);
		expect(bad).toMatchObject({
			competition: "ar/liga-profesional",
			status: "partial",
			exitCode: 2,
		});
		// La incidencia de la LPF lleva su league_id y no toca la de la otra liga.
		const lpfIssues = (
			await db.pool.query(
				`SELECT entity_id FROM data_quality_issues WHERE kind = 'standings_mismatch' AND league_id = $1 AND resolved_at IS NULL`,
				[lpfId],
			)
		).rows;
		expect(lpfIssues).toEqual([{ entity_id: issueEntity }]);
		expect(
			await count(
				`SELECT count(*) FROM data_quality_issues WHERE league_id IS NULL`,
			),
		).toBe(0);
		expect(
			(
				await db.pool.query(`SELECT league_id FROM sync_log WHERE id = $1`, [
					bad.syncId,
				])
			).rows[0].league_id,
		).toBe(lpfId);
		expect(await fakeState()).toEqual(before);

		// Una corrida limpia cierra la incidencia de la LPF y deja abierta la de la otra liga.
		const clean = await runSync(
			{ mode: "full", profile: AR_LIGA_PROFESIONAL },
			deps({
				promiedos: failingAdapter("promiedos"),
				espn: okAdapter("espn"),
			}),
		);
		expect(clean).toMatchObject({ status: "success", exitCode: 0 });
		expect(
			await count(
				`SELECT count(*) FROM data_quality_issues WHERE league_id = $1 AND resolved_at IS NULL`,
				[lpfId],
			),
		).toBe(0);
		expect(await fakeState()).toEqual(before);
	});

	it("isPromiedosPersistentlyDown mira solo las corridas de su liga", async () => {
		const someId = "00000000-0000-0000-0000-000000000000";
		await db.pool.query(`DELETE FROM sync_log WHERE league_id = $1`, [lpfId]);
		expect(await isPromiedosPersistentlyDown(db.pool, someId, fakeId)).toBe(
			true,
		);
		expect(await isPromiedosPersistentlyDown(db.pool, someId, lpfId)).toBe(
			false,
		);
	});

	it("escribe season_teams de ambos equipos de cada partido escrito, sin duplicar", async () => {
		const lpfSeason = await seasonOf(lpfId);
		const n = () =>
			count(`SELECT count(*) FROM season_teams WHERE season_id = $1`, [
				lpfSeason,
			]);
		// La carga inicial dejo a los 30 equipos como participantes.
		expect(await n()).toBe(30);
		await db.pool.query(`DELETE FROM season_teams WHERE season_id = $1`, [
			lpfSeason,
		]);
		const moved = okAdapter("espn");
		moved.fetchSnapshot = async () => {
			const snap = fullSnapshot("espn");
			snap.standings = [];
			snap.fixtures[0] = {
				...snap.fixtures[0],
				kickoffUtc: "2026-01-21T18:00:00.000Z",
			};
			return snap;
		};
		const run = () =>
			runSync(
				{ mode: "full", profile: AR_LIGA_PROFESIONAL },
				deps({ promiedos: failingAdapter("promiedos"), espn: moved }),
			);
		expect(await run()).toMatchObject({ updated: 1 });
		// Solo el partido reprogramado se reescribio: sus dos equipos quedan en la temporada.
		expect(await n()).toBe(2);
		// Reprocesar el mismo payload no cambia nada ni rompe la clave primaria.
		expect(await run()).toMatchObject({ updated: 0 });
		expect(await n()).toBe(2);
		// La corrida de la LPF no agrego participantes a la otra liga.
		expect((await fakeState()).seasonTeams).toBe(0);
	});

	it("paridad: perfil sin fila en leagues o sin temporada actual da exit 3 y no toca datos", async () => {
		const logsBefore = await count(`SELECT count(*) FROM sync_log`);
		const fixturesBefore = await count(`SELECT count(*) FROM fixtures`);
		const adapters = {
			promiedos: failingAdapter("promiedos"),
			espn: okAdapter("espn"),
		};
		const noLeague = await runSync(
			{
				mode: "full",
				profile: {
					...FAKE_PROFILE,
					key: "zz/no-existe",
					leagueSlug: "no-existe",
				},
			},
			deps(adapters),
		);
		expect(noLeague).toMatchObject({
			status: "config_error",
			exitCode: 3,
			syncId: null,
		});
		expect(noLeague.warnings.join()).toContain("no existe leagues");

		await db.pool.query(
			`UPDATE seasons SET is_current = false WHERE league_id = $1`,
			[fakeId],
		);
		const noSeason = await runSync(
			{ mode: "full", profile: FAKE_PROFILE },
			deps(adapters),
		);
		await db.pool.query(
			`UPDATE seasons SET is_current = true WHERE league_id = $1`,
			[fakeId],
		);
		expect(noSeason).toMatchObject({ status: "config_error", exitCode: 3 });
		expect(noSeason.warnings.join()).toContain("no hay temporada actual");

		expect(await count(`SELECT count(*) FROM sync_log`)).toBe(logsBefore);
		expect(await count(`SELECT count(*) FROM fixtures`)).toBe(fixturesBefore);
	});

	it("runProfiles recorre las ligas en secuencia: una que falla no frena a la otra y el exit code es el maximo", async () => {
		await db.pool.query(`DELETE FROM sync_log`);
		await db.pool.query(`DELETE FROM fixtures`);
		await db.pool.query(
			`DELETE FROM source_mappings WHERE entity_type = 'fixture'`,
		);
		const order: string[] = [];
		const espn = okAdapter("espn");
		espn.fetchSnapshot = async (ctx) => {
			order.push(ctx.profile?.key ?? "?");
			if (ctx.profile?.key === "ar/liga-profesional")
				throw new SourceError("schema_error", "no valida", "espn", {
					raw: 1,
				});
			return { ...fullSnapshot("espn"), standings: [] };
		};
		const res = await runProfiles(
			{ mode: "full" },
			deps({ promiedos: failingAdapter("promiedos"), espn }),
			[AR_LIGA_PROFESIONAL, FAKE_PROFILE],
		);
		expect(order).toEqual(["ar/liga-profesional", "zz/liga-falsa"]);
		expect(res.outcomes.map((o) => [o.competition, o.exitCode])).toEqual([
			["ar/liga-profesional", 1],
			["zz/liga-falsa", 0],
		]);
		expect(res.exitCode).toBe(1);
		const logs = (
			await db.pool.query(
				`SELECT league_id, source, status FROM sync_log ORDER BY started_at`,
			)
		).rows;
		expect(logs).toEqual([
			{ league_id: lpfId, source: "lpf", status: "schema_error" },
			{ league_id: fakeId, source: "falsa", status: "success" },
		]);
		// Cada liga escribio solo en su temporada.
		expect(await fixturesOf(fakeId)).toBe(15);
		expect(await fixturesOf(lpfId)).toBe(0);
	});
});
