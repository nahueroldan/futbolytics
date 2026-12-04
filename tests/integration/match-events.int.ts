import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { withTransaction } from "../../scripts/pipeline/lib/db";
import type {
	NormalizedMatchEvent,
	SourceSnapshot,
} from "../../scripts/pipeline/sources/types";
import {
	applyMatchEvents,
	applySnapshot,
	type WritePolicy,
} from "../../scripts/pipeline/write";
import { fullSnapshot } from "../helpers/snapshot";
import { createTestDb, DB_URL, leagueIdOf, type TestDb } from "./db-helper";

const ev = (
	fixtureExt: string,
	seq: number,
	over: Partial<NormalizedMatchEvent> = {},
): NormalizedMatchEvent => ({
	externalId: `${fixtureExt}:${seq}`,
	seq,
	type: "goal",
	teamExtId: "",
	minute: 10 + seq,
	minuteExtra: null,
	playerName: `Jugador ${seq}`,
	jersey: seq + 1,
	...over,
});

describe.skipIf(!DB_URL)(
	"match_events (Postgres real, schema temporal)",
	() => {
		let db: TestDb;
		let leagueId: string;
		const applyAll = (snap: SourceSnapshot, policy: WritePolicy = "primary") =>
			withTransaction(db.pool, async (c) => {
				await applySnapshot(c, snap, { policy, seasonYear: 2026, leagueId });
				return applyMatchEvents(c, snap, { seasonYear: 2026, leagueId });
			});
		const rows = async (ext: string) =>
			(
				await db.pool.query(
					`SELECT e.type, e.minute, e.minute_extra, e.player_name, e.jersey, e.external_id, e.seq, t.slug AS team
				   FROM match_events e
				   JOIN fixtures f ON f.id = e.fixture_id
				   JOIN source_mappings m ON m.internal_id = f.id AND m.external_id = $1
				   JOIN teams t ON t.id = e.team_id
				  ORDER BY e.minute, e.minute_extra NULLS FIRST, e.seq`,
					[ext],
				)
			).rows;
		const total = async () =>
			Number(
				(await db.pool.query(`SELECT count(*) FROM match_events`)).rows[0]
					.count,
			);

		const withEvents = (build: (s: SourceSnapshot) => void) => {
			const snap = fullSnapshot("espn");
			build(snap);
			return snap;
		};

		beforeAll(async () => {
			db = await createTestDb();
			leagueId = await leagueIdOf(db.pool);
		});
		afterAll(async () => {
			await db?.drop();
		});

		it("escribe goles y tarjetas del partido finished con equipo, minuto, jugador y dorsal", async () => {
			const snap = withEvents((s) => {
				const f = s.fixtures[1]; // 2-1
				f.events = [
					ev(f.externalId, 0, {
						teamExtId: f.homeTeamExtId,
						minute: 18,
						type: "penalty_goal",
					}),
					ev(f.externalId, 1, {
						teamExtId: f.awayTeamExtId,
						minute: 45,
						minuteExtra: 2,
						type: "yellow_card",
					}),
					ev(f.externalId, 2, {
						teamExtId: f.homeTeamExtId,
						minute: 70,
						playerName: null,
						jersey: null,
						type: "own_goal",
					}),
				];
			});
			const r = await applyAll(snap);
			expect(r).toEqual({ fixtures: 1, events: 3, skipped: 0 });
			const out = await rows("espn-fx-1");
			expect(out).toHaveLength(3);
			expect(out[0]).toMatchObject({
				type: "penalty_goal",
				minute: 18,
				player_name: "Jugador 0",
				jersey: 1,
				external_id: "espn-fx-1:0",
			});
			expect(out[1]).toMatchObject({
				type: "yellow_card",
				minute: 45,
				minute_extra: 2,
			});
			expect(out[2]).toMatchObject({
				type: "own_goal",
				player_name: null,
				jersey: null,
			});
		});

		it("idempotente: aplicar dos veces el mismo snapshot deja el mismo conjunto", async () => {
			const snap = withEvents((s) => {
				const f = s.fixtures[1];
				f.events = [
					ev(f.externalId, 0, { teamExtId: f.homeTeamExtId }),
					ev(f.externalId, 1, { teamExtId: f.awayTeamExtId }),
				];
			});
			await applyAll(snap);
			const first = await total();
			await applyAll(snap);
			expect(await total()).toBe(first);
			expect(first).toBe(2);
		});

		it("reemplaza el conjunto del partido cuando la fuente lo corrige", async () => {
			const snap = withEvents((s) => {
				const f = s.fixtures[1];
				f.events = [
					ev(f.externalId, 0, {
						teamExtId: f.homeTeamExtId,
						playerName: "Corregido",
						minute: 33,
					}),
				];
			});
			await applyAll(snap);
			const out = await rows("espn-fx-1");
			expect(out).toHaveLength(1);
			expect(out[0]).toMatchObject({ player_name: "Corregido", minute: 33 });
		});

		it("sin `events` (la fuente no trajo details) NO borra lo guardado", async () => {
			const snap = fullSnapshot("espn"); // events undefined en todos
			const r = await applyAll(snap);
			expect(r.fixtures).toBe(0);
			expect(await rows("espn-fx-1")).toHaveLength(1);
			const withNull = withEvents((s) => {
				for (const f of s.fixtures) f.events = null;
			});
			await applyAll(withNull);
			expect(await rows("espn-fx-1")).toHaveLength(1);
		});

		it("`events: []` si es un detalle presente: vacia el partido", async () => {
			const snap = withEvents((s) => {
				s.fixtures[1].events = [];
			});
			const r = await applyAll(snap);
			expect(r).toEqual({ fixtures: 1, events: 0, skipped: 0 });
			expect(await rows("espn-fx-1")).toHaveLength(0);
		});

		it("verify-only tambien escribe el detalle y no toca otros partidos", async () => {
			const snap = withEvents((s) => {
				const f = s.fixtures[2];
				f.events = [ev(f.externalId, 0, { teamExtId: f.awayTeamExtId })];
			});
			await applyAll(snap, "verify-only");
			expect(await rows("espn-fx-2")).toHaveLength(1);
			expect(await rows("espn-fx-3")).toHaveLength(0);
		});

		it("omite eventos de un equipo sin mapping y los cuenta", async () => {
			const snap = withEvents((s) => {
				const f = s.fixtures[4];
				f.events = [
					ev(f.externalId, 0, { teamExtId: f.homeTeamExtId }),
					ev(f.externalId, 1, { teamExtId: "999999" }),
				];
			});
			const r = await applyAll(snap);
			expect(r).toMatchObject({ fixtures: 1, events: 1, skipped: 1 });
		});

		it("no escribe eventos de un partido scheduled", async () => {
			const snap = withEvents((s) => {
				const f = s.fixtures[6];
				f.status = "scheduled";
				f.homeScore = null;
				f.awayScore = null;
				f.events = [ev(f.externalId, 0, { teamExtId: f.homeTeamExtId })];
			});
			await db.pool.query(`DELETE FROM match_events`);
			const r = await applyAll(snap);
			// La fuente lo marca scheduled: aunque la base lo tenga finished, no se aplica detalle.
			expect(r.fixtures).toBe(0);
		});

		it("la unicidad (fixture, external_id) impide duplicados", async () => {
			const f = (
				await db.pool.query(`SELECT id, home_team_id FROM fixtures LIMIT 1`)
			).rows[0];
			const insert = () =>
				db.pool.query(
					`INSERT INTO match_events (fixture_id, team_id, type, minute, external_id) VALUES ($1, $2, 'goal', 5, 'dup:0')`,
					[f.id, f.home_team_id],
				);
			await insert();
			await expect(insert()).rejects.toThrow(
				/match_events_fixture_external_uidx/,
			);
		});
	},
);
