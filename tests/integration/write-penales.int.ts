import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { withTransaction } from "../../scripts/pipeline/lib/db";
import type {
	NormalizedFixture,
	SourceSnapshot,
} from "../../scripts/pipeline/sources/types";
import {
	applyMatchEvents,
	applySnapshot,
	type WritePolicy,
} from "../../scripts/pipeline/write";
import { loadTeamMappings } from "../../scripts/seed-mappings";
import { createTestDb, DB_URL, leagueIdOf, type TestDb } from "./db-helper";

const PHASE = "apertura-playoffs";

describe.skipIf(!DB_URL)(
	"write: penales, ida y vuelta y duplicados (Postgres real)",
	() => {
		let db: TestDb;
		let leagueId: string;
		const [t1, t2] = loadTeamMappings().teams.map((t) => t.espnId);

		const fx = (over: Partial<NormalizedFixture>): NormalizedFixture => ({
			externalId: "e1",
			homeTeamExtId: t1,
			awayTeamExtId: t2,
			kickoffUtc: "2026-05-01T20:00:00.000Z",
			round: 1,
			phaseHint: PHASE,
			status: "finished",
			homeScore: 2,
			awayScore: 2,
			...over,
		});
		const snap = (
			fixtures: NormalizedFixture[],
			duplicates?: SourceSnapshot["duplicates"],
		): SourceSnapshot => ({
			source: "espn",
			fetchedAt: "2026-11-25T12:00:00.000Z",
			fixtures,
			standings: [],
			relegation: [],
			warnings: [],
			duplicates,
			raw: [],
		});
		const apply = (s: SourceSnapshot, policy: WritePolicy = "primary") =>
			withTransaction(db.pool, (c) =>
				applySnapshot(c, s, { policy, seasonYear: 2026, leagueId }),
			);
		const rows = async () =>
			(
				await db.pool.query(
					`SELECT m.external_id, f.status, f.home_score, f.away_score, f.home_penalties,
				        f.away_penalties, f.leg, f.tie_key
				   FROM fixtures f JOIN source_mappings m ON m.internal_id = f.id AND m.source = 'espn'
				  ORDER BY m.external_id`,
				)
			).rows;
		const reset = async () => {
			await db.pool.query(`DELETE FROM match_events`);
			await db.pool.query(`DELETE FROM fixtures`);
			await db.pool.query(
				`DELETE FROM source_mappings WHERE entity_type = 'fixture'`,
			);
			await db.pool.query(`DELETE FROM data_quality_issues`);
		};

		beforeAll(async () => {
			db = await createTestDb();
			leagueId = await leagueIdOf(db.pool);
		});
		afterAll(async () => {
			await db?.drop();
		});

		it("escribe los penales y es idempotente", async () => {
			await reset();
			const s = snap([fx({ homePenalties: 4, awayPenalties: 3 })]);
			expect(await apply(s)).toMatchObject({ inserted: 1, updated: 0 });
			expect(await rows()).toMatchObject([
				{ home_score: 2, away_score: 2, home_penalties: 4, away_penalties: 3 },
			]);
			expect(await apply(s)).toMatchObject({
				inserted: 0,
				updated: 0,
				unchanged: 1,
			});
		});

		it("completa penales/leg/tie_key en un partido finished ya guardado y no los borra despues", async () => {
			await reset();
			await apply(snap([fx({})]));
			const full = fx({
				homePenalties: 4,
				awayPenalties: 3,
				leg: 1,
				tieKey: "k",
			});
			expect(await apply(snap([full]))).toMatchObject({ updated: 1 });
			// La otra fuente (sin penales ni leg) no borra lo guardado.
			expect(await apply(snap([fx({})]))).toMatchObject({
				updated: 0,
				unchanged: 1,
			});
			expect(await rows()).toMatchObject([
				{ home_penalties: 4, away_penalties: 3, leg: 1, tie_key: "k" },
			]);
		});

		it("un finished con penales nunca vuelve atras", async () => {
			await reset();
			await apply(snap([fx({ homePenalties: 4, awayPenalties: 3 })]));
			const back = fx({
				status: "scheduled",
				homeScore: null,
				awayScore: null,
				homePenalties: null,
				awayPenalties: null,
			});
			expect(await apply(snap([back]))).toMatchObject({
				updated: 0,
				unchanged: 1,
			});
			expect(await rows()).toMatchObject([
				{ status: "finished", home_penalties: 4, away_penalties: 3 },
			]);
		});

		it("inserta ida y vuelta (localia invertida) como dos partidos con el mismo tie_key", async () => {
			await reset();
			await db.pool.query(
				`UPDATE season_phases SET legs = 2 WHERE slug = '${PHASE}'`,
			);
			try {
				const ida = fx({ externalId: "ida", leg: 1, tieKey: "k" });
				const vuelta = fx({
					externalId: "vuelta",
					homeTeamExtId: t2,
					awayTeamExtId: t1,
					kickoffUtc: "2026-05-08T20:00:00.000Z",
					leg: 2,
					tieKey: "k",
					homeScore: 1,
					awayScore: 0,
				});
				expect(await apply(snap([ida, vuelta]))).toMatchObject({
					inserted: 2,
					skippedInvalid: 0,
				});
				expect(await apply(snap([ida, vuelta]))).toMatchObject({
					updated: 0,
					unchanged: 2,
				});
				expect(await rows()).toMatchObject([
					{ external_id: "ida", leg: 1, tie_key: "k" },
					{ external_id: "vuelta", leg: 2, tie_key: "k" },
				]);

				// Detalle de la vuelta: no cae en la ida por localia invertida.
				await db.pool.query(
					`UPDATE fixtures SET status = 'scheduled' WHERE id IN
					 (SELECT internal_id FROM source_mappings WHERE external_id = 'ida')`,
				);
				const withEvents = snap([
					{
						...ida,
						events: [
							{
								externalId: "ida:0",
								seq: 0,
								type: "goal",
								teamExtId: t1,
								minute: 5,
								minuteExtra: null,
								playerName: "X",
								jersey: null,
							},
						],
					},
				]);
				// La ida figura scheduled en la base: sin detalle. Y el match inverso
				// (la vuelta) no debe recibir los eventos de la ida.
				const r = await withTransaction(db.pool, (c) =>
					applyMatchEvents(c, withEvents, { seasonYear: 2026, leagueId }),
				);
				expect(r.fixtures).toBe(0);
			} finally {
				await db.pool.query(
					`UPDATE season_phases SET legs = 1 WHERE slug = '${PHASE}'`,
				);
			}
		});

		it("duplicado descartado: incidencia informativa, idempotente y se cierra sola", async () => {
			await reset();
			const dup = {
				phaseHint: PHASE,
				homeTeamExtId: t1,
				awayTeamExtId: t2,
				kept: { externalId: "e1", status: "finished" as const },
				discarded: { externalId: "old", status: "postponed" as const },
			};
			const open = async () =>
				Number(
					(
						await db.pool.query(
							`SELECT count(*) FROM data_quality_issues
						  WHERE kind = 'duplicate_fixture_discarded' AND resolved_at IS NULL`,
						)
					).rows[0].count,
				);
			const r = await apply(snap([fx({})], [dup]));
			expect(r.conflicts).toBe(0);
			expect(await open()).toBe(1);
			await apply(snap([fx({})], [dup]));
			expect(await open()).toBe(1);
			await apply(snap([fx({})], []));
			expect(await open()).toBe(0);
			expect(
				Number(
					(await db.pool.query(`SELECT count(*) FROM fixtures`)).rows[0].count,
				),
			).toBe(1);
		});
	},
);
