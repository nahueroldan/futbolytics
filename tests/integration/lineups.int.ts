import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { withTransaction } from "../../scripts/pipeline/lib/db";
import { HttpClient } from "../../scripts/pipeline/lib/http";
import { AR_LIGA_PROFESIONAL } from "../../scripts/pipeline/profiles";
import type { CompetitionProfile } from "../../scripts/pipeline/profiles/types";
import { type RunDeps, runSync } from "../../scripts/pipeline/run";
import { normalizeLineups } from "../../scripts/pipeline/sources/espn-lineup";
import type { SourceAdapter } from "../../scripts/pipeline/sources/types";
import { syncLineups } from "../../scripts/pipeline/sync-lineups";
import { applyLineup } from "../../scripts/pipeline/write-lineup";
import { loadFixture } from "../unit/pipeline/helpers";
import { createTestDb, DB_URL, leagueIdOf, type TestDb } from "./db-helper";

// biome-ignore lint/suspicious/noExplicitAny: payloads de ESPN sin tipar, se mutan a mano
type Json = Record<string, any>;

const NOW = new Date("2026-12-04T12:00:00Z");
// Equipos reales del mapping (ids de ESPN de las muestras reales: 17, 9739, 15).
const ROSARIO = "17";
const ALDOSIVI = "9739";
const RACING = "15";
const BOCA = "5";
const ESTUDIANTES = "8";
const INDEPENDIENTE = "11";
const FULLTIME_EVENT = "401841491";
const AET_EVENT = "401872179";

const fulltime = () => loadFixture<Json>("espn-summary-2026-fulltime.json");
const aet = () => loadFixture<Json>("espn-summary-2026-aet.json");

/** Clona la muestra real cambiando evento y equipos (para armar mas partidos). */
function summary(
	base: Json,
	eventId: string,
	homeExt: string,
	awayExt: string,
	mutate?: (p: Json) => void,
): Json {
	const p = structuredClone(base);
	p.header.id = eventId;
	p.rosters[0].team.id = homeExt;
	p.rosters[1].team.id = awayExt;
	mutate?.(p);
	return p;
}

const FAKE: CompetitionProfile = {
	...AR_LIGA_PROFESIONAL,
	key: "zz/liga-falsa",
	scope: "zz",
	leagueSlug: "liga-falsa",
	syncSource: "falsa",
	espn: { ...AR_LIGA_PROFESIONAL.espn, leagueSlug: "xx.1" },
	lineups: { maxPerRun: 60 },
};

const espnOk: SourceAdapter = {
	name: "espn",
	capabilities: {
		fixtures: true,
		standings: true,
		groups: true,
		relegation: false,
		kickoffIsUtc: true,
	},
	fetchSnapshot: async () => {
		throw new Error("no deberia pedirse");
	},
};

describe.skipIf(!DB_URL)("sync de alineaciones (Postgres real)", () => {
	let db: TestDb;
	let lpfId: string;
	let fakeId: string;
	let phaseId: string;
	let fakePhaseId: string;
	let calls: string[];
	let responses: Map<string, Json | number>;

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

	/** Partido con su mapping de ESPN; `day` mayor = mas reciente. */
	const addFixture = async (o: {
		event: string;
		home: string;
		away: string;
		day: number;
		status?: string;
		phase?: string;
		season?: number;
	}): Promise<string> => {
		const phase = o.phase ?? phaseId;
		const { rows } = await q(
			`INSERT INTO fixtures (season_id, phase_id, home_team_id, away_team_id, match_date, round, status)
			 SELECT p.season_id, p.id, $2, $3, $4, 1, $5 FROM season_phases p WHERE p.id = $1
			 RETURNING id`,
			[
				phase,
				await teamId(o.home),
				await teamId(o.away),
				new Date(Date.UTC(2026, 2, o.day, 20)),
				o.status ?? "finished",
			],
		);
		await q(
			`INSERT INTO source_mappings (source, entity_type, external_id, internal_id)
			 VALUES ('espn', 'fixture', $1, $2)`,
			[o.event, rows[0].id],
		);
		return rows[0].id as string;
	};

	/** HttpClient real con un fetch simulado por `responses` (sin esperas). */
	const makeHttp = () =>
		new HttpClient({
			fetchImpl: (async (url: string) => {
				calls.push(url);
				const id = /summary\?event=(\d+)/.exec(url)?.[1] ?? "";
				const r = responses.get(id);
				if (r === undefined) return new Response("x", { status: 404 });
				if (typeof r === "number") return new Response("x", { status: r });
				return new Response(JSON.stringify(r), { status: 200 });
			}) as unknown as typeof fetch,
			sleep: async () => undefined,
			random: () => 0,
			env: {},
		});
	const deps = () => ({
		pool: db.pool,
		http: makeHttp(),
		now: () => NOW,
		log: () => undefined,
		artifactsDir: `${process.env.TMPDIR ?? "/tmp"}/futbolytics-test-artifacts`,
	});
	const run = (limit = 60, profile = AR_LIGA_PROFESIONAL, league = lpfId) =>
		syncLineups(profile, { leagueId: league, seasonYear: 2026 }, deps(), {
			limit,
		});

	const lineupRows = async (fixtureId: string) =>
		(
			await q(
				`SELECT * FROM match_lineup_players WHERE fixture_id = $1 ORDER BY team_id, player_id`,
				[fixtureId],
			)
		).rows;
	const issues = async (kind = "lineup_invalid") =>
		(
			await q(
				`SELECT * FROM data_quality_issues WHERE kind = $1 ORDER BY first_seen`,
				[kind],
			)
		).rows;
	/** Foto del estado de alineaciones y jugadores (para comparar corridas). */
	const snapshot = async () => ({
		lineups: (
			await q(`SELECT * FROM match_lineups ORDER BY fixture_id, team_id`)
		).rows,
		players: (
			await q(
				`SELECT * FROM match_lineup_players ORDER BY fixture_id, team_id, player_id`,
			)
		).rows,
		persons: (await q(`SELECT * FROM players ORDER BY slug`)).rows,
		mappings: (
			await q(
				`SELECT external_id, internal_id FROM source_mappings WHERE entity_type = 'player' ORDER BY external_id`,
			)
		).rows,
	});

	beforeAll(async () => {
		db = await createTestDb();
		lpfId = await leagueIdOf(db.pool);
		phaseId = (
			await q(
				`SELECT p.id FROM season_phases p JOIN seasons s ON s.id = p.season_id
				  WHERE s.league_id = $1 AND s.year_start = 2026 AND p.slug = 'apertura'`,
				[lpfId],
			)
		).rows[0].id;
		// Liga falsa de otro ambito, con un partido pendiente de alineacion.
		await q(
			`INSERT INTO leagues (slug, country_code, tier, type, scope) VALUES ('liga-falsa', 'AR', 1, 'league', 'zz')`,
		);
		fakeId = await leagueIdOf(db.pool, "liga-falsa");
		const fakeSeason = await q(
			`INSERT INTO seasons (league_id, name, year_start, year_end, is_current)
			 VALUES ($1, '2026', 2026, 2026, true) RETURNING id`,
			[fakeId],
		);
		fakePhaseId = (
			await q(
				`INSERT INTO season_phases (season_id, slug, name, kind) VALUES ($1, 'regular', 'Regular', 'regular') RETURNING id`,
				[fakeSeason.rows[0].id],
			)
		).rows[0].id;
	});
	afterAll(async () => {
		await db?.drop();
	});
	beforeEach(async () => {
		calls = [];
		responses = new Map();
		await q(`DELETE FROM match_lineup_players`);
		await q(`DELETE FROM match_lineups`);
		await q(`DELETE FROM data_quality_issues`);
		await q(`DELETE FROM fixtures`);
		await q(
			`DELETE FROM source_mappings WHERE entity_type IN ('player', 'fixture')`,
		);
		await q(`DELETE FROM players`);
	});

	it("primera corrida: escribe las dos alineaciones reales y crea los jugadores", async () => {
		const fx = await addFixture({
			event: FULLTIME_EVENT,
			home: ROSARIO,
			away: ALDOSIVI,
			day: 10,
		});
		responses.set(FULLTIME_EVENT, fulltime());
		const r = await run();
		expect(r).toMatchObject({
			candidates: 1,
			matchesWritten: 1,
			teamsCreated: 2,
			teamsUpdated: 0,
			matchesPending: 0,
			matchesInvalid: 0,
			aborted: false,
		});
		expect(calls).toEqual([
			`https://site.api.espn.com/apis/site/v2/sports/soccer/arg.1/summary?event=${FULLTIME_EVENT}`,
		]);

		const rows = await lineupRows(fx);
		expect(rows).toHaveLength(46);
		for (const [ext, formation] of [
			[ROSARIO, "4-2-3-1"],
			[ALDOSIVI, "4-4-2"],
		]) {
			const team = await teamId(ext);
			const head = (
				await q(
					`SELECT formation FROM match_lineups WHERE fixture_id = $1 AND team_id = $2`,
					[fx, team],
				)
			).rows;
			expect(head).toEqual([{ formation }]);
			const starters = rows.filter((x) => x.team_id === team && x.is_starter);
			expect(
				starters.map((x) => x.formation_place).sort((m, n) => m - n),
			).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
		}

		// Jugador creado desde la alineacion: lo minimo, con mapping.
		const di = (
			await q(
				`SELECT p.*, sm.external_id FROM players p
				   JOIN source_mappings sm ON sm.internal_id = p.id AND sm.source = 'espn' AND sm.entity_type = 'player'
				  WHERE sm.external_id = '108223'`,
			)
		).rows[0];
		expect(di).toMatchObject({
			slug: "angel-di-maria-108223",
			name: "Ángel Di María",
			short_name: "Á. Di María",
			position: "MID",
			team_id: await teamId(ROSARIO),
			shirt_number: 11,
		});
		expect(r.playersCreated).toHaveLength(46);
		expect(await count(`SELECT count(*) FROM players`)).toBe(46);
		expect(await count(`SELECT count(*) FROM player_team_seasons`)).toBe(0);

		const line = (
			await q(
				`SELECT * FROM match_lineup_players WHERE fixture_id = $1 AND player_id = $2`,
				[fx, di.id],
			)
		).rows[0];
		expect(line).toMatchObject({
			team_id: await teamId(ROSARIO),
			is_starter: true,
			formation_place: 10,
			position_code: "AM",
			position_group: "MID",
			minutes: 85,
			subbed_in_minute: null,
			subbed_out_minute: 85,
			shots: 5,
			fouls_committed: 1,
			fouls_suffered: 1,
		});
		// Suplente que entra al 85: 5 minutos; goleador del visitante.
		const sub = (
			await q(
				`SELECT mlp.* FROM match_lineup_players mlp JOIN source_mappings sm ON sm.internal_id = mlp.player_id
				  WHERE sm.entity_type = 'player' AND sm.external_id = '172427' AND mlp.fixture_id = $1`,
				[fx],
			)
		).rows[0];
		expect(sub).toMatchObject({
			is_starter: false,
			formation_place: null,
			position_code: "SUB",
			position_group: null,
			minutes: 5,
			subbed_in_minute: 85,
		});
		expect(r.warnings.join("\n")).toMatch(/jugadores creados/);
	});

	it("alargue: los minutos llegan a 120", async () => {
		const fx = await addFixture({
			event: AET_EVENT,
			home: ROSARIO,
			away: RACING,
			day: 11,
		});
		responses.set(AET_EVENT, aet());
		await run();
		const keeper = (
			await q(
				`SELECT mlp.minutes FROM match_lineup_players mlp JOIN source_mappings sm ON sm.internal_id = mlp.player_id
				  WHERE sm.external_id = '195621' AND mlp.fixture_id = $1`,
				[fx],
			)
		).rows[0];
		expect(keeper.minutes).toBe(120);
	});

	it("usa jugadores ya mapeados (por source_mappings) sin duplicarlos", async () => {
		await addFixture({
			event: FULLTIME_EVENT,
			home: ROSARIO,
			away: ALDOSIVI,
			day: 10,
		});
		const id = (
			await q(
				`INSERT INTO players (slug, team_id, name) VALUES ('di-maria-del-plantel', $1, 'Angel Di Maria') RETURNING id`,
				[await teamId(ROSARIO)],
			)
		).rows[0].id;
		await q(
			`INSERT INTO source_mappings (source, entity_type, external_id, internal_id) VALUES ('espn', 'player', '108223', $1)`,
			[id],
		);
		responses.set(FULLTIME_EVENT, fulltime());
		const r = await run();
		expect(r.playersCreated).toHaveLength(45);
		expect(await count(`SELECT count(*) FROM players`)).toBe(46);
		// El jugador existente no se toca.
		const p = (await q(`SELECT slug, name FROM players WHERE id = $1`, [id]))
			.rows[0];
		expect(p).toEqual({ slug: "di-maria-del-plantel", name: "Angel Di Maria" });
		expect(
			await count(
				`SELECT count(*) FROM match_lineup_players WHERE player_id = $1`,
				[id],
			),
		).toBe(1);
	});

	it("idempotente: la segunda corrida no pide ni cambia nada; applyLineup repetido es no-op", async () => {
		const fx = await addFixture({
			event: FULLTIME_EVENT,
			home: ROSARIO,
			away: ALDOSIVI,
			day: 10,
		});
		responses.set(FULLTIME_EVENT, fulltime());
		await run();
		const before = await snapshot();
		calls = [];
		const second = await run();
		expect(second.candidates).toBe(0);
		expect(calls).toHaveLength(0);
		expect(await snapshot()).toEqual(before);

		// Reescribir los mismos datos directamente tampoco cambia nada.
		const team = normalizeLineups(fulltime(), FULLTIME_EVENT).teams[0];
		const home = await teamId(ROSARIO);
		const again = await withTransaction(db.pool, (c) =>
			applyLineup(c, team.players, {
				leagueId: lpfId,
				fixtureId: fx,
				teamId: home,
				formation: "4-2-3-1",
			}),
		);
		expect(again).toEqual({ outcome: "unchanged", playersCreated: [] });
		expect(await snapshot()).toEqual(before);
	});

	it("si ESPN corrige un dato, se actualiza (incluso un cambio de lugares)", async () => {
		const fx = await addFixture({
			event: FULLTIME_EVENT,
			home: ROSARIO,
			away: ALDOSIVI,
			day: 10,
		});
		responses.set(FULLTIME_EVENT, fulltime());
		await run();
		const home = await teamId(ROSARIO);
		const team = normalizeLineups(fulltime(), FULLTIME_EVENT).teams[0];
		const fixed = structuredClone(team.players);
		const [a, b] = fixed.filter((p) => p.isStarter);
		[a.formationPlace, b.formationPlace] = [b.formationPlace, a.formationPlace];
		a.stats.goals = 2;
		const res = await withTransaction(db.pool, (c) =>
			applyLineup(c, fixed, {
				leagueId: lpfId,
				fixtureId: fx,
				teamId: home,
				formation: "4-3-3",
			}),
		);
		expect(res.outcome).toBe("updated");
		const heads = (
			await q(
				`SELECT formation FROM match_lineups WHERE fixture_id = $1 AND team_id = $2`,
				[fx, home],
			)
		).rows;
		expect(heads[0].formation).toBe("4-3-3");
		expect(
			(await lineupRows(fx)).filter((r) => r.team_id === home && r.goals === 2),
		).toHaveLength(1);
		expect(
			await count(
				`SELECT count(*) FROM match_lineup_players WHERE fixture_id = $1 AND team_id = $2`,
				[fx, home],
			),
		).toBe(23);
	});

	it("10 titulares: no escribe ese equipo (ni parcial), deja incidencia y se cierra al corregirse", async () => {
		const fx = await addFixture({
			event: "9001",
			home: BOCA,
			away: ESTUDIANTES,
			day: 10,
		});
		responses.set(
			"9001",
			summary(fulltime(), "9001", BOCA, ESTUDIANTES, (p) => {
				const s = p.rosters[1].roster.find((x: Json) => x.starter);
				s.starter = false;
				s.formationPlace = "0";
			}),
		);
		const r = await run();
		expect(r).toMatchObject({
			matchesInvalid: 1,
			matchesWritten: 1,
			teamsCreated: 1,
		});
		// El equipo valido se escribe; el invalido, nada.
		expect(
			await count(`SELECT count(*) FROM match_lineups WHERE fixture_id = $1`, [
				fx,
			]),
		).toBe(1);
		expect(
			await count(
				`SELECT count(*) FROM match_lineup_players WHERE fixture_id = $1 AND team_id = $2`,
				[fx, await teamId(ESTUDIANTES)],
			),
		).toBe(0);
		const open = await issues();
		expect(open).toHaveLength(1);
		expect(open[0]).toMatchObject({
			entity_type: "fixture",
			entity_id: fx,
			source: "espn",
			league_id: lpfId,
			resolved_at: null,
		});
		expect(JSON.stringify(open[0].details)).toMatch(/10 titulares/);

		// Reintento sin corregir: sigue UNA sola incidencia.
		await run();
		expect(await issues()).toHaveLength(1);

		// ESPN corrige: se escribe el equipo que faltaba y la incidencia se cierra sola.
		responses.set("9001", summary(fulltime(), "9001", BOCA, ESTUDIANTES));
		await run();
		expect(
			await count(`SELECT count(*) FROM match_lineups WHERE fixture_id = $1`, [
				fx,
			]),
		).toBe(2);
		expect((await issues())[0].resolved_at).not.toBeNull();
	});

	it("formation_place repetido o formacion invalida: no escribe y deja incidencia", async () => {
		const fx1 = await addFixture({
			event: "9101",
			home: BOCA,
			away: ESTUDIANTES,
			day: 10,
		});
		const fx2 = await addFixture({
			event: "9102",
			home: BOCA,
			away: INDEPENDIENTE,
			day: 9,
		});
		responses.set(
			"9101",
			summary(fulltime(), "9101", BOCA, ESTUDIANTES, (p) => {
				const s = p.rosters[0].roster.filter((x: Json) => x.starter);
				s[1].formationPlace = s[0].formationPlace;
				p.rosters[1].formation = "9-9-9";
			}),
		);
		responses.set(
			"9102",
			summary(fulltime(), "9102", BOCA, INDEPENDIENTE, (p) => {
				p.rosters[0].formation = "4-4-3";
				p.rosters[1].formation = null;
			}),
		);
		const r = await run();
		expect(r).toMatchObject({ matchesInvalid: 2, matchesWritten: 0 });
		expect(await count(`SELECT count(*) FROM match_lineups`)).toBe(0);
		expect(await count(`SELECT count(*) FROM match_lineup_players`)).toBe(0);
		expect(await count(`SELECT count(*) FROM players`)).toBe(0);
		const open = await issues();
		expect(open.map((i) => i.entity_id).sort()).toEqual([fx1, fx2].sort());
		const text = JSON.stringify(open.map((i) => i.details));
		expect(text).toMatch(/repetido/);
		expect(text).toMatch(/formato invalido|incoherente|sin formacion/);
	});

	it("respuesta de otro evento o con equipos ajenos: invalida el partido entero", async () => {
		await addFixture({ event: "9201", home: BOCA, away: ESTUDIANTES, day: 10 });
		await addFixture({
			event: "9202",
			home: BOCA,
			away: INDEPENDIENTE,
			day: 9,
		});
		responses.set("9201", summary(fulltime(), "otro", BOCA, ESTUDIANTES));
		responses.set("9202", summary(fulltime(), "9202", BOCA, RACING));
		const r = await run();
		expect(r.matchesInvalid).toBe(2);
		expect(await count(`SELECT count(*) FROM match_lineups`)).toBe(0);
		expect(await issues()).toHaveLength(2);
	});

	it("alineacion sin publicar (o partido no terminado en ESPN): sin incidencia, se reintenta", async () => {
		const fx = await addFixture({
			event: "9301",
			home: BOCA,
			away: ESTUDIANTES,
			day: 10,
		});
		await addFixture({
			event: "9302",
			home: BOCA,
			away: INDEPENDIENTE,
			day: 9,
		});
		responses.set("9301", { header: { id: "9301" }, rosters: [] });
		responses.set(
			"9302",
			summary(fulltime(), "9302", BOCA, INDEPENDIENTE, (p) => {
				p.header.competitions[0].status.type.completed = false;
			}),
		);
		const r = await run();
		expect(r).toMatchObject({
			matchesPending: 2,
			matchesWritten: 0,
			matchesInvalid: 0,
		});
		expect(await count(`SELECT count(*) FROM match_lineups`)).toBe(0);
		expect(await issues()).toHaveLength(0);

		// ESPN publica la alineacion: en la proxima corrida entra sola.
		responses.set("9301", summary(fulltime(), "9301", BOCA, ESTUDIANTES));
		calls = [];
		const next = await run();
		expect(calls).toHaveLength(2);
		expect(next.matchesWritten).toBe(1);
		expect(
			await count(`SELECT count(*) FROM match_lineups WHERE fixture_id = $1`, [
				fx,
			]),
		).toBe(2);
	});

	it("solo pide partidos finished de la temporada actual con mapping y sin alineacion", async () => {
		await addFixture({ event: "9401", home: BOCA, away: ESTUDIANTES, day: 10 });
		await addFixture({
			event: "9402",
			home: BOCA,
			away: INDEPENDIENTE,
			day: 9,
			status: "scheduled",
		});
		await addFixture({
			event: "9403",
			home: ESTUDIANTES,
			away: INDEPENDIENTE,
			day: 8,
			status: "live",
		});
		// Partido terminado sin mapping de ESPN: no se puede pedir, se avisa.
		await q(
			`INSERT INTO fixtures (season_id, phase_id, home_team_id, away_team_id, match_date, round, status)
			 SELECT season_id, id, $2, $3, now(), 2, 'finished' FROM season_phases WHERE id = $1`,
			[phaseId, await teamId(ESTUDIANTES), await teamId(BOCA)],
		);
		for (const e of ["9401", "9402", "9403"])
			responses.set(e, summary(fulltime(), e, BOCA, ESTUDIANTES));
		const r = await run();
		expect(calls).toHaveLength(1);
		expect(calls[0]).toMatch(/event=9401$/);
		expect(r.warnings.join("\n")).toMatch(
			/1 partido\(s\) terminados sin mapping/,
		);
	});

	it("tope por corrida: los mas recientes primero; el backfill se completa en varias corridas", async () => {
		const days = [3, 20, 11, 15, 7];
		const aways = [ESTUDIANTES, INDEPENDIENTE, RACING, ROSARIO, ALDOSIVI];
		// Eventos 950..954 con fecha 3, 20, 11, 15, 7 (de marzo).
		for (const [i, day] of days.entries()) {
			await addFixture({ event: `95${i}`, home: BOCA, away: aways[i], day });
			responses.set(`95${i}`, summary(fulltime(), `95${i}`, BOCA, aways[i]));
		}
		const first = await run(2);
		expect(first).toMatchObject({
			candidates: 2,
			missingTotal: 5,
			matchesWritten: 2,
		});
		expect(calls.map((u) => u.slice(-3))).toEqual(["951", "953"]); // dias 20 y 15
		expect(first.warnings[0]).toMatch(/3 partidos mas esperan cupo/);

		calls = [];
		const second = await run(2);
		expect(calls.map((u) => u.slice(-3))).toEqual(["952", "954"]); // dias 11 y 7
		expect(second.missingTotal).toBe(3);

		calls = [];
		const third = await run(2);
		expect(calls.map((u) => u.slice(-3))).toEqual(["950"]);
		expect(third.matchesWritten).toBe(1);
		expect(await count(`SELECT count(*) FROM match_lineups`)).toBe(10);
		expect((await run(2)).candidates).toBe(0);
	});

	it("limite 0 no hace nada; un partido con incidencia abierta va al final del orden", async () => {
		await addFixture({ event: "9501", home: BOCA, away: ESTUDIANTES, day: 20 });
		await addFixture({
			event: "9502",
			home: BOCA,
			away: INDEPENDIENTE,
			day: 10,
		});
		responses.set(
			"9501",
			summary(fulltime(), "9501", BOCA, ESTUDIANTES, (p) => {
				p.rosters[0].formation = "x";
				p.rosters[1].formation = "x";
			}),
		);
		responses.set("9502", summary(fulltime(), "9502", BOCA, INDEPENDIENTE));
		expect((await run(0)).candidates).toBe(0);
		expect(calls).toHaveLength(0);

		await run(1); // el mas reciente (9501) es invalido y queda con incidencia
		expect(await issues()).toHaveLength(1);
		calls = [];
		await run(1);
		// ahora el invalido va despues: el cupo de 1 es para el 9502
		expect(calls[0]).toMatch(/event=9502$/);
		expect(await count(`SELECT count(*) FROM match_lineups`)).toBe(2);
	});

	it("aislamiento por liga: otra competencia no se toca ni comparte incidencias", async () => {
		const lpfFx = await addFixture({
			event: "9601",
			home: BOCA,
			away: ESTUDIANTES,
			day: 10,
		});
		const fakeFx = await addFixture({
			event: "9602",
			home: INDEPENDIENTE,
			away: RACING,
			day: 11,
			phase: fakePhaseId,
		});
		responses.set(
			"9601",
			summary(fulltime(), "9601", BOCA, ESTUDIANTES, (p) => {
				p.rosters[0].formation = "x";
			}),
		);
		responses.set("9602", summary(fulltime(), "9602", INDEPENDIENTE, RACING));
		await run(); // LPF: solo el 9601
		expect(calls).toHaveLength(1);
		expect(calls[0]).toMatch(/event=9601$/);
		expect(
			await count(`SELECT count(*) FROM match_lineups WHERE fixture_id = $1`, [
				fakeFx,
			]),
		).toBe(0);

		calls = [];
		const fake = await run(60, FAKE, fakeId);
		expect(calls).toHaveLength(1);
		expect(calls[0]).toMatch(/xx\.1\/summary\?event=9602$/);
		expect(fake.matchesWritten).toBe(1);
		expect(
			await count(`SELECT count(*) FROM match_lineups WHERE fixture_id = $1`, [
				lpfFx,
			]),
		).toBe(1); // el equipo valido de la LPF
		const open = await issues();
		expect(open).toHaveLength(1);
		expect(open[0].league_id).toBe(lpfId);
	});

	it("temporada de otro anio: no se pide", async () => {
		const old = (
			await q(
				`SELECT p.id FROM season_phases p JOIN seasons s ON s.id = p.season_id
				  WHERE s.league_id = $1 AND s.year_start = 2025 AND p.slug = 'apertura'`,
				[lpfId],
			)
		).rows[0].id;
		await addFixture({
			event: "9701",
			home: BOCA,
			away: ESTUDIANTES,
			day: 10,
			phase: old,
		});
		responses.set("9701", summary(fulltime(), "9701", BOCA, ESTUDIANTES));
		const r = await run();
		expect(r.candidates).toBe(0);
		expect(calls).toHaveLength(0);
	});

	it("429 corta la etapa sin reintentar; un 404 omite ese partido y sigue", async () => {
		await addFixture({ event: "9801", home: BOCA, away: ESTUDIANTES, day: 12 });
		await addFixture({
			event: "9802",
			home: BOCA,
			away: INDEPENDIENTE,
			day: 11,
		});
		await addFixture({
			event: "9803",
			home: ESTUDIANTES,
			away: INDEPENDIENTE,
			day: 10,
		});
		responses.set("9802", summary(fulltime(), "9802", BOCA, INDEPENDIENTE));
		const ok = await run(); // 9801 -> 404, 9802 ok, 9803 -> 404
		expect(ok).toMatchObject({
			matchesFailed: 2,
			matchesWritten: 1,
			aborted: false,
		});
		expect(await issues()).toHaveLength(0);

		calls = [];
		responses.set("9801", 429);
		const blocked = await run();
		expect(blocked.aborted).toBe(true);
		expect(calls).toHaveLength(1); // cortó al primer 429, sin reintentos ni mas requests
		expect(blocked.warnings.join("\n")).toMatch(/se corta la etapa/);
	});

	describe("integrado a runSync", () => {
		const runDeps = (): RunDeps => ({
			pool: db.pool,
			http: makeHttp(),
			adapters: { promiedos: espnOk, espn: espnOk },
			env: {},
			now: () => NOW,
			log: () => undefined,
			artifactsDir: `${process.env.TMPDIR ?? "/tmp"}/futbolytics-test-artifacts`,
		});

		const aways = [ESTUDIANTES, INDEPENDIENTE, RACING];
		const seed = async (events: string[]) => {
			for (const [i, e] of events.entries()) {
				await addFixture({ event: e, home: BOCA, away: aways[i], day: 10 + i });
				responses.set(e, summary(fulltime(), e, BOCA, aways[i]));
			}
		};

		it("--lineups-only: modo lineups, suma a sync_log y respeta --lineups-limit", async () => {
			await seed(["990", "991", "992"]);
			const out = await runSync(
				{ mode: "lineups", lineups: true, lineupsLimit: 1 },
				runDeps(),
			);
			expect(out.status).toBe("success");
			expect(out.exitCode).toBe(0);
			expect(calls).toHaveLength(1);
			expect(calls[0]).toMatch(/event=992$/); // el mas reciente
			expect(out.inserted).toBe(2 + 46);
			expect(out.warnings[0]).toMatch(
				/^alineaciones: 1\/1 partidos procesados/,
			);
			const log = (
				await q(`SELECT mode, status FROM sync_log WHERE id = $1`, [out.syncId])
			).rows[0];
			expect(log).toEqual({ mode: "lineups", status: "success" });
		});

		it("sin --lineups-limit usa el tope del perfil (results: 10)", async () => {
			await seed(["990", "991", "992"]);
			const out = await runSync({ mode: "results", lineups: true }, runDeps());
			// Sin partidos pendientes en results: se saltea el sync de resultados pero no las alineaciones.
			expect(out.status).toBe("success");
			expect(calls).toHaveLength(3);
			expect(out.warnings.join("\n")).toMatch(/sin partidos en la ventana/);
			expect(await count(`SELECT count(*) FROM match_lineups`)).toBe(6);
			// Sin nada nuevo que escribir, vuelve a quedar "skipped" y no pide nada.
			calls = [];
			const again = await runSync(
				{ mode: "results", lineups: true },
				runDeps(),
			);
			expect(again.status).toBe("skipped");
			expect(calls).toHaveLength(0);
		});

		it("una alineacion invalida AISLADA es solo aviso (incidencia), no alerta, en ningun modo", async () => {
			await addFixture({
				event: "9910",
				home: BOCA,
				away: ESTUDIANTES,
				day: 10,
			});
			responses.set(
				"9910",
				summary(fulltime(), "9910", BOCA, ESTUDIANTES, (p) => {
					p.rosters[0].formation = "x";
					p.rosters[1].formation = "x";
				}),
			);
			const results = await runSync(
				{ mode: "results", lineups: true },
				runDeps(),
			);
			expect(results).toMatchObject({ status: "skipped", exitCode: 0 });
			expect(results.warnings.join("\n")).toMatch(/omitido/);
			const only = await runSync({ mode: "lineups", lineups: true }, runDeps());
			expect(only).toMatchObject({ status: "success", exitCode: 0 });
			expect(only.warnings.join("\n")).toMatch(/omitido/);
		});

		it("un 429 en las alineaciones deja partial/exit 2 tambien en results", async () => {
			await seed(["990"]);
			responses.set("990", 429);
			const out = await runSync({ mode: "results", lineups: true }, runDeps());
			expect(out).toMatchObject({ status: "partial", exitCode: 2 });
		});
	});
});
