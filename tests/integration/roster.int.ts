import { readFileSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { HttpClient } from "../../scripts/pipeline/lib/http";
import { AR_LIGA_PROFESIONAL } from "../../scripts/pipeline/profiles";
import type { CompetitionProfile } from "../../scripts/pipeline/profiles/types";
import { type RunDeps, runSync } from "../../scripts/pipeline/run";
import type { SourceAdapter } from "../../scripts/pipeline/sources/types";
import { syncRoster } from "../../scripts/pipeline/sync-roster";
import { loadTeamMappings } from "../../scripts/seed-mappings";
import { fullSnapshot } from "../helpers/snapshot";
import { createTestDb, DB_URL, leagueIdOf, type TestDb } from "./db-helper";

const espnOk: SourceAdapter = {
	name: "espn",
	capabilities: {
		fixtures: true,
		standings: true,
		groups: true,
		relegation: false,
		kickoffIsUtc: true,
	},
	fetchSnapshot: async () => fullSnapshot("espn"),
};

type Athlete = Record<string, unknown>;
interface Payload {
	team: { id: string };
	athletes: Athlete[];
}

const NOW = new Date("2026-12-04T12:00:00Z");
const TODAY = "2026-12-04";
const BOCA = "5";
const ESTUDIANTES = "8";
const INDEPENDIENTE = "11";

const bocaFixture = (): Payload =>
	JSON.parse(
		readFileSync(
			path.resolve("tests/fixtures/sources/espn-roster-boca.json"),
			"utf8",
		),
	);

/** Plantel sintetico de `n` jugadores (ids `<equipo>-<i>`), con un arquero. */
function synthetic(teamExt: string, n = 20): Payload {
	return {
		team: { id: teamExt },
		athletes: Array.from({ length: n }, (_, i) => ({
			id: `${teamExt}00${i}`,
			fullName: `Jugador ${teamExt} ${i}`,
			shortName: `J. ${i}`,
			jersey: String(i + 1),
			dateOfBirth: "1998-05-10T08:00Z",
			height: 70,
			weight: 160,
			citizenshipCountry: { abbreviation: "ARG" },
			position: { abbreviation: i === 0 ? "G" : "M", name: "x" },
		})),
	};
}

/** Liga falsa de otro ambito para probar el aislamiento. */
const FAKE: CompetitionProfile = {
	...AR_LIGA_PROFESIONAL,
	key: "zz/liga-falsa",
	scope: "zz",
	leagueSlug: "liga-falsa",
	syncSource: "falsa",
};

describe.skipIf(!DB_URL)("sync de plantel (Postgres real)", () => {
	let db: TestDb;
	let lpfId: string;
	let lpfSeasonId: string;
	let calls: string[];
	let responses: Map<string, Payload | number>;

	const q = (sql: string, params: unknown[] = []) => db.pool.query(sql, params);
	const count = async (sql: string, params: unknown[] = []) =>
		Number((await q(sql, params)).rows[0].count);
	const teamId = async (ext: string) =>
		(
			await q(
				`SELECT internal_id FROM source_mappings WHERE source = 'espn' AND entity_type = 'team' AND external_id = $1`,
				[ext],
			)
		).rows[0].internal_id as string;

	/** HttpClient real con un fetch simulado por `responses` (sin esperas). */
	const makeHttp = () =>
		new HttpClient({
			fetchImpl: (async (url: string) => {
				calls.push(url);
				const id = /teams\/(\d+)\/roster/.exec(url)?.[1] ?? "";
				const r = responses.get(id);
				if (r === undefined) return new Response("x", { status: 404 });
				if (typeof r === "number") return new Response("x", { status: r });
				return new Response(JSON.stringify(r), { status: 200 });
			}) as unknown as typeof fetch,
			sleep: async () => undefined,
			random: () => 0,
			env: {},
		});
	const runRoster = (profile: CompetitionProfile, leagueId: string) =>
		syncRoster(
			profile,
			{ leagueId, seasonYear: 2026 },
			{
				pool: db.pool,
				http: makeHttp(),
				now: () => NOW,
				log: () => undefined,
				artifactsDir: `${process.env.TMPDIR ?? "/tmp"}/futbolytics-test-artifacts`,
			},
		);
	const lpf = () => runRoster(AR_LIGA_PROFESIONAL, lpfId);
	const reset = () => {
		calls = [];
		responses = new Map<string, Payload | number>([
			[BOCA, bocaFixture()],
			[ESTUDIANTES, synthetic(ESTUDIANTES)],
			[INDEPENDIENTE, synthetic(INDEPENDIENTE)],
		]);
	};
	/** Foto completa del estado de plantel (para comparar corridas). */
	const snapshot = async () => ({
		players: (await q(`SELECT * FROM players ORDER BY slug`)).rows,
		pts: (
			await q(
				`SELECT * FROM player_team_seasons ORDER BY player_id, team_id, season_id`,
			)
		).rows,
		mappings: (
			await q(
				`SELECT external_id, internal_id FROM source_mappings WHERE entity_type = 'player' ORDER BY external_id`,
			)
		).rows,
		countries: (await q(`SELECT code FROM countries ORDER BY code`)).rows,
	});

	beforeAll(async () => {
		db = await createTestDb();
		await q(`UPDATE seasons SET is_current = (name = '2026')`);
		lpfId = await leagueIdOf(db.pool);
		lpfSeasonId = (
			await q(
				`SELECT id FROM seasons WHERE league_id = $1 AND year_start = 2026`,
				[lpfId],
			)
		).rows[0].id;
		// season_teams de la LPF: solo 3 equipos (lo que el pipeline de partidos dejaria).
		for (const ext of [BOCA, ESTUDIANTES, INDEPENDIENTE])
			await q(`INSERT INTO season_teams (season_id, team_id) VALUES ($1, $2)`, [
				lpfSeasonId,
				await teamId(ext),
			]);
		// Liga falsa con un cuarto equipo, para el aislamiento.
		await q(
			`INSERT INTO leagues (slug, country_code, tier, type, scope) VALUES ('liga-falsa', 'AR', 1, 'league', 'zz')`,
		);
		const fakeSeason = await q(
			`INSERT INTO seasons (league_id, name, year_start, year_end, is_current)
			 SELECT id, '2026', 2026, 2026, true FROM leagues WHERE slug = 'liga-falsa' RETURNING id`,
		);
		await q(`INSERT INTO season_teams (season_id, team_id) VALUES ($1, $2)`, [
			fakeSeason.rows[0].id,
			await teamId("12"),
		]);
	});
	afterAll(async () => {
		await db?.drop();
	});

	it("primera corrida: carga el plantel real de Boca y los sinteticos", async () => {
		reset();
		const r = await lpf();
		expect(r).toMatchObject({
			inserted: 47 + 20 + 20,
			updated: 0,
			left: 0,
			teamsTotal: 3,
			teamsWritten: 3,
			teamsOmitted: 0,
			aborted: false,
		});
		expect(calls).toHaveLength(3);
		expect(calls.every((u) => u.includes("/soccer/arg.1/teams/"))).toBe(true);

		const garcia = (
			await q(
				`SELECT p.*, sm.external_id FROM players p
				   JOIN source_mappings sm ON sm.internal_id = p.id AND sm.source = 'espn' AND sm.entity_type = 'player'
				  WHERE sm.external_id = '145617'`,
			)
		).rows[0];
		expect(garcia).toMatchObject({
			slug: "javier-garcia-145617",
			name: "Javier García",
			short_name: "J. García",
			nationality: "AR",
			height_cm: 183,
			weight_kg: 74,
			shirt_number: 30,
			position: "GK",
			team_id: await teamId(BOCA),
		});
		expect(garcia.date_of_birth.toISOString().slice(0, 10)).toBe("1987-01-29");

		const row = (
			await q(
				`SELECT * FROM player_team_seasons WHERE player_id = $1 AND season_id = $2`,
				[garcia.id, lpfSeasonId],
			)
		).rows[0];
		expect(row).toMatchObject({
			team_id: await teamId(BOCA),
			shirt_number: 30,
			position_code: "GK",
			is_current: true,
			left_date: null,
		});
		// Paises nuevos creados con su codigo de 2 letras (FK de players.nationality).
		const codes = (await q(`SELECT code FROM countries`)).rows.map(
			(c) => c.code,
		);
		expect(codes).toEqual(expect.arrayContaining(["AR", "UY", "PY", "CO"]));
		expect(await count(`SELECT count(*) FROM players`)).toBe(87);
		expect(
			await count(`SELECT count(*) FROM player_team_seasons WHERE is_current`),
		).toBe(87);
	});

	it("idempotente: correrla dos veces deja exactamente el mismo estado", async () => {
		reset();
		const before = await snapshot();
		const r = await lpf();
		expect(r).toMatchObject({
			inserted: 0,
			updated: 0,
			left: 0,
			moved: 0,
			teamsWritten: 3,
		});
		expect(await snapshot()).toEqual(before);
	});

	it("un dato que ESPN no informa no pisa lo guardado; el cambio de nombre no cambia el slug", async () => {
		reset();
		const boca = responses.get(BOCA) as Payload;
		const garcia = boca.athletes.find((a) => a.id === "145617") as Athlete;
		garcia.fullName = "Javier Garcia Renombrado";
		for (const k of [
			"jersey",
			"height",
			"weight",
			"dateOfBirth",
			"citizenshipCountry",
		])
			delete garcia[k];
		const r = await lpf();
		expect(r.updated).toBe(1);
		const p = (
			await q(`SELECT * FROM players WHERE slug = 'javier-garcia-145617'`)
		).rows[0];
		expect(p).toMatchObject({
			name: "Javier Garcia Renombrado",
			shirt_number: 30,
			height_cm: 183,
			weight_kg: 74,
			nationality: "AR",
		});
		expect(p.date_of_birth).not.toBeNull();
	});

	it("un jugador que sale del plantel queda is_current=false con left_date y no se borra", async () => {
		reset();
		const boca = responses.get(BOCA) as Payload;
		boca.athletes = boca.athletes.filter((a) => a.id !== "166323"); // Montero
		const r = await lpf();
		expect(r.left).toBe(1);
		const pts = (
			await q(
				`SELECT pts.* FROM player_team_seasons pts
				   JOIN source_mappings sm ON sm.internal_id = pts.player_id AND sm.external_id = '166323'`,
			)
		).rows;
		expect(pts).toHaveLength(1);
		expect(pts[0].is_current).toBe(false);
		expect(pts[0].left_date.toISOString().slice(0, 10)).toBe(TODAY);
		expect(await count(`SELECT count(*) FROM players`)).toBe(87);

		// Vuelve al plantel: se reactiva.
		reset();
		await lpf();
		const back = (
			await q(
				`SELECT pts.is_current, pts.left_date FROM player_team_seasons pts
				   JOIN source_mappings sm ON sm.internal_id = pts.player_id AND sm.external_id = '166323'`,
			)
		).rows[0];
		expect(back).toEqual({ is_current: true, left_date: null });
	});

	it("pase interno: el jugador pasa al plantel nuevo y deja de ser vigente en el viejo", async () => {
		reset();
		const boca = responses.get(BOCA) as Payload;
		const mover = boca.athletes.find((a) => a.id === "145617") as Athlete;
		boca.athletes = boca.athletes.filter((a) => a !== mover);
		(responses.get(ESTUDIANTES) as Payload).athletes.push(mover);
		const r = await lpf();
		// Boca va primero (orden por slug): lo da de baja; si no, lo hubiera movido.
		expect(r.left + r.moved).toBe(1);
		const rows = (
			await q(
				`SELECT pts.team_id, pts.is_current FROM player_team_seasons pts
				   JOIN source_mappings sm ON sm.internal_id = pts.player_id AND sm.external_id = '145617'
				  ORDER BY pts.is_current`,
			)
		).rows;
		expect(rows).toEqual([
			{ team_id: await teamId(BOCA), is_current: false },
			{ team_id: await teamId(ESTUDIANTES), is_current: true },
		]);
		expect(
			(
				await q(
					`SELECT team_id FROM players WHERE slug = 'javier-garcia-145617'`,
				)
			).rows[0].team_id,
		).toBe(await teamId(ESTUDIANTES));
	});

	it("un equipo invalido no escribe nada, deja incidencia con league_id y no frena a los demas", async () => {
		reset();
		await lpf(); // estado estable con los rosters base
		const before = await snapshot();
		responses.set(ESTUDIANTES, synthetic(ESTUDIANTES, 5)); // < 15 jugadores
		const r = await lpf();
		expect(r).toMatchObject({
			teamsWritten: 2,
			teamsOmitted: 1,
			aborted: false,
		});
		// Ni un solo cambio: ni el equipo invalido ni (idempotente) los demas.
		expect(await snapshot()).toEqual(before);
		const issues = (
			await q(
				`SELECT * FROM data_quality_issues WHERE kind = 'roster_invalid' AND resolved_at IS NULL`,
			)
		).rows;
		expect(issues).toHaveLength(1);
		expect(issues[0]).toMatchObject({
			entity_type: "team",
			entity_id: ESTUDIANTES,
			source: "espn",
			league_id: lpfId,
		});
		expect(issues[0].details.errors[0]).toContain("minimo 15");

		// Con el roster arreglado se escribe y la incidencia se cierra sola.
		reset();
		await lpf();
		expect(
			await count(
				`SELECT count(*) FROM data_quality_issues WHERE kind = 'roster_invalid' AND resolved_at IS NULL`,
			),
		).toBe(0);
	});

	it("roster vacio, ids repetidos y jugador sin id no pisan lo guardado", async () => {
		const before = await snapshot();
		for (const bad of [
			{ team: { id: BOCA }, athletes: [] },
			{
				team: { id: BOCA },
				athletes: [...synthetic(BOCA).athletes, ...synthetic(BOCA).athletes],
			},
			{
				team: { id: BOCA },
				athletes: [...synthetic(BOCA).athletes, { fullName: "Sin id" }],
			},
			{ team: { id: "999" }, athletes: synthetic(BOCA).athletes },
		]) {
			reset();
			responses.set(BOCA, bad as Payload);
			const r = await lpf();
			expect(r.teamsOmitted).toBe(1);
			expect(await snapshot()).toEqual(before);
		}
		reset();
		await lpf();
	});

	it("un error de SQL en un equipo hace rollback de ese equipo solamente", async () => {
		reset();
		const before = await snapshot();
		// Nombre mas largo que varchar(150): falla el INSERT de un jugador nuevo de Boca.
		const boca = responses.get(BOCA) as Payload;
		boca.athletes.push({
			id: "777001",
			fullName: "N".repeat(200),
			position: { abbreviation: "F" },
		});
		const r = await lpf();
		expect(r.teamsOmitted).toBe(1);
		expect(r.teamsWritten).toBe(2);
		expect(await snapshot()).toEqual(before);
		expect(r.warnings.join()).toContain("plantel boca-juniors: omitido");
		await q(
			`UPDATE data_quality_issues SET resolved_at = now() WHERE resolved_at IS NULL`,
		);
	});

	it("403 corta la etapa sin reintentos ni cambiar de identidad", async () => {
		reset();
		responses.set(ESTUDIANTES, 403);
		const r = await lpf();
		// Orden por slug: boca-juniors (ok), estudiantes (403) y se corta antes de independiente.
		expect(calls).toHaveLength(2);
		expect(r).toMatchObject({
			aborted: true,
			teamsWritten: 1,
			teamsOmitted: 2,
		});
		expect(r.warnings.join()).toContain("se corta la etapa");
	});

	it("429 tampoco se reintenta", async () => {
		reset();
		responses.set(BOCA, 429);
		const r = await lpf();
		expect(calls).toHaveLength(1);
		expect(r).toMatchObject({ aborted: true, teamsWritten: 0 });
	});

	it("tope de tiempo: corta y deja el resto para la proxima corrida", async () => {
		reset();
		let t = 0;
		const r = await syncRoster(
			AR_LIGA_PROFESIONAL,
			{ leagueId: lpfId, seasonYear: 2026 },
			{
				pool: db.pool,
				http: makeHttp(),
				now: () => NOW,
				log: () => undefined,
				clock: () => (t += 200_000),
				budgetMs: 300_000,
			},
		);
		expect(r.aborted).toBe(true);
		expect(r.teamsWritten).toBeGreaterThanOrEqual(1);
		expect(r.teamsWritten + r.teamsOmitted).toBe(3);
		expect(r.warnings.join()).toContain("tope de 300 s");
	});

	it("aislamiento por liga: la liga falsa usa solo sus equipos, su temporada y sus incidencias", async () => {
		reset();
		const before = await snapshot();
		const fakeId = await leagueIdOf(db.pool, "liga-falsa");
		// Lanus (12) es el unico equipo de la liga falsa; su roster es invalido.
		responses.set("12", synthetic("12", 3));
		const bad = await runRoster(FAKE, fakeId);
		expect(bad).toMatchObject({ teamsTotal: 1, teamsOmitted: 1 });
		expect(calls).toHaveLength(1);
		expect(calls[0]).toContain("/teams/12/roster");
		expect(await snapshot()).toEqual(before); // la LPF no se toco
		const issue = (
			await q(
				`SELECT league_id FROM data_quality_issues WHERE entity_id = '12' AND kind = 'roster_invalid'`,
			)
		).rows;
		expect(issue).toEqual([{ league_id: fakeId }]);
		expect(
			await count(
				`SELECT count(*) FROM data_quality_issues WHERE league_id = $1 AND entity_id = '12'`,
				[lpfId],
			),
		).toBe(0);

		// Roster valido de la liga falsa: solo escribe en SU temporada.
		responses.set("12", synthetic("12", 20));
		await runRoster(FAKE, fakeId);
		const seasons = (
			await q(
				`SELECT DISTINCT s.league_id FROM player_team_seasons pts
				   JOIN seasons s ON s.id = pts.season_id
				   JOIN source_mappings sm ON sm.internal_id = pts.player_id AND sm.external_id LIKE '1200%'`,
			)
		).rows.filter((r) => r.league_id !== undefined);
		expect(seasons.map((s) => s.league_id)).toEqual([fakeId]);
		// y no cerro ni toco las incidencias de la LPF (ya sin ninguna).
		expect(
			await count(
				`SELECT count(*) FROM data_quality_issues WHERE league_id = $1 AND resolved_at IS NULL`,
				[lpfId],
			),
		).toBe(0);
	});

	it("un perfil sin `roster` no sincroniza nada", async () => {
		reset();
		const { roster: _omit, ...sinRoster } = AR_LIGA_PROFESIONAL;
		const r = await runRoster(sinRoster, lpfId);
		expect(calls).toHaveLength(0);
		expect(r.warnings.join()).toContain("no lo declara");
	});

	describe("integracion con runSync", () => {
		const deps = (): RunDeps => ({
			pool: db.pool,
			http: makeHttp(),
			adapters: {} as RunDeps["adapters"],
			env: { SOURCE_PROMIEDOS_ENABLED: "false" },
			now: () => NOW,
			log: () => undefined,
			artifactsDir: `${process.env.TMPDIR ?? "/tmp"}/futbolytics-test-artifacts`,
		});

		it("mode roster (--roster-only): fila propia de sync_log con conteos y sin tocar partidos", async () => {
			reset();
			await q(`DELETE FROM player_team_seasons`);
			await q(`DELETE FROM source_mappings WHERE entity_type = 'player'`);
			await q(`DELETE FROM players`);
			const out = await runSync({ mode: "roster" }, deps());
			expect(out).toMatchObject({
				status: "success",
				exitCode: 0,
				inserted: 87,
				updated: 0,
				sourceUsed: "espn",
			});
			const log = (
				await q(`SELECT * FROM sync_log WHERE id = $1`, [out.syncId])
			).rows[0];
			expect(log).toMatchObject({
				mode: "roster",
				status: "success",
				rows_inserted: 87,
				rows_updated: 0,
				league_id: lpfId,
				source_used: "espn",
			});
			expect(log.warnings[0]).toMatch(/^plantel: 3\/3 equipos, \+87 jugadores/);
			expect(await count(`SELECT count(*) FROM fixtures`)).toBe(0);
		});

		it("un equipo invalido deja la corrida en partial / exit 2", async () => {
			reset();
			responses.set(INDEPENDIENTE, synthetic(INDEPENDIENTE, 2));
			const out = await runSync({ mode: "roster" }, deps());
			expect(out).toMatchObject({ status: "partial", exitCode: 2 });
			expect(out.warnings.join()).toContain("plantel independiente: omitido");
			await q(
				`UPDATE data_quality_issues SET resolved_at = now() WHERE resolved_at IS NULL`,
			);
		});

		it("full con roster: el plantel de los 30 equipos va en la MISMA fila de sync_log que los partidos", async () => {
			reset();
			await q(`UPDATE sync_log SET status = 'failed' WHERE status = 'running'`);
			for (const t of loadTeamMappings().teams)
				if (!responses.has(t.espnId))
					responses.set(t.espnId, synthetic(t.espnId));
			const out = await runSync(
				{ mode: "full", roster: true },
				{
					...deps(),
					adapters: {
						espn: espnOk,
						promiedos: espnOk,
					},
				},
			);
			// 15 partidos (ESPN primaria) + jugadores nuevos de los 27 equipos que faltaban.
			expect(out.status).toBe("success");
			expect(out.inserted).toBe(15 + 27 * 20);
			expect(calls).toHaveLength(30);
			const log = (
				await q(`SELECT * FROM sync_log WHERE id = $1`, [out.syncId])
			).rows[0];
			expect(log).toMatchObject({ mode: "full", rows_inserted: 15 + 27 * 20 });
			expect(
				log.warnings.some((w: string) =>
					w.startsWith("plantel: 30/30 equipos"),
				),
			).toBe(true);
			expect(
				await count(
					`SELECT count(DISTINCT team_id) FROM player_team_seasons WHERE season_id = $1 AND is_current`,
					[lpfSeasonId],
				),
			).toBe(30);
		});

		it("full sin la opcion roster no pide plantel", async () => {
			reset();
			const out = await runSync(
				{ mode: "full" },
				{ ...deps(), adapters: { espn: espnOk, promiedos: espnOk } },
			);
			expect(out.status).toBe("success");
			expect(calls).toHaveLength(0);
		});

		it("results nunca sincroniza plantel (ni siquiera con roster: true)", async () => {
			reset();
			const out = await runSync({ mode: "results", roster: true }, deps());
			expect(out.status).toBe("skipped");
			expect(calls).toHaveLength(0);
		});
	});
});
