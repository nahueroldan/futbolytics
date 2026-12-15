import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildBracket } from "@/lib/analytics/bracket";
import {
	getCompetitionTeams,
	getCupKnockoutMatches,
	getDayMatches,
	getFixtureDays,
	getFixtureIndex,
	getRoundMatches,
	getSeasonContext,
	getZoneStandings,
	zoneNames,
} from "@/lib/data";
import { withTransaction } from "../../scripts/pipeline/lib/db";
import { CONMEBOL_LIBERTADORES } from "../../scripts/pipeline/profiles";
import {
	normalizeScoreboard,
	normalizeStandings,
} from "../../scripts/pipeline/sources/espn";
import {
	espnScoreboardSchema,
	espnStandingsSchema,
} from "../../scripts/pipeline/sources/espn.schema";
import type { SourceSnapshot } from "../../scripts/pipeline/sources/types";
import { applyMatchEvents, applySnapshot } from "../../scripts/pipeline/write";
import { loadTeamMappings, seedMappings } from "../../scripts/seed-mappings";
import { loadFixture } from "../unit/pipeline/helpers";
import { createTestDb, DB_URL, leagueIdOf, type TestDb } from "./db-helper";

const KEY = "conmebol/libertadores";

/**
 * Lecturas de la capa de datos sobre la edicion 2026 de la Libertadores (capturas
 * reales de ESPN cargadas como el pipeline): lo que consumen tablas, fixture y llaves.
 * Usan la clave de catalogo directo, asi que valen con la competencia en `preview`
 * o `live`.
 */
describe.skipIf(!DB_URL)("Libertadores: capa de datos para la UI", () => {
	let db: TestDb;
	const globalPool = globalThis as unknown as { __futbolyticsPool?: unknown };

	beforeAll(async () => {
		db = await createTestDb();
		globalPool.__futbolyticsPool = db.pool;
		const warnings: string[] = [];
		const snap: SourceSnapshot = {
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
		const leagueId = await leagueIdOf(db.pool, "conmebol-libertadores");
		await withTransaction(db.pool, async (c) => {
			await seedMappings(
				c,
				loadTeamMappings("db/seeds/team_mappings_conmebol.json"),
			);
			await applySnapshot(c, snap, {
				policy: "primary",
				seasonYear: 2026,
				leagueId,
			});
			await applyMatchEvents(c, snap, { seasonYear: 2026, leagueId });
		});
	});
	afterAll(async () => {
		delete globalPool.__futbolyticsPool;
		await db?.drop();
	});

	it("contexto de temporada: 4 fases en orden y las tablas son las de grupos", async () => {
		const ctx = await getSeasonContext(KEY);
		expect(ctx?.season.name).toBe("2026");
		expect(ctx?.phases.map((p) => p.slug)).toEqual([
			"previa",
			"grupos",
			"eliminatorias",
			"final",
		]);
		// La tabla a mostrar es siempre la de grupos, aunque la fase vigente sea otra.
		expect(ctx?.standingsPhase?.slug).toBe("grupos");
	});

	it("equipos de la competencia: los de season_teams de su temporada, sin los de otras ligas", async () => {
		const teams = await getCompetitionTeams(KEY);
		// Solo clubes de la copa (ninguno de la LPF sembrada aparte: aca no hay LPF cargada).
		expect(teams.length).toBeGreaterThanOrEqual(32);
		expect(teams.map((t) => t.slug)).toContain("flamengo");
		const names = teams.map((t) => t.name);
		expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
		expect(new Set(teams.map((t) => t.id)).size).toBe(teams.length);
		// Competencia inexistente o sin datos: lista vacia, no error.
		expect(await getCompetitionTeams("zz/nada")).toEqual([]);
	});

	it("tablas: 8 grupos A-H de 4 equipos, con posiciones", async () => {
		const rows = await getZoneStandings(undefined, KEY);
		expect(rows).toHaveLength(32);
		const groups = zoneNames(rows);
		expect(groups).toEqual(["A", "B", "C", "D", "E", "F", "G", "H"]);
		for (const g of groups) {
			const grp = rows.filter((r) => r.group === g);
			expect(grp).toHaveLength(4);
			expect(grp.map((r) => r.position).sort()).toEqual([1, 2, 3, 4]);
			expect(grp.every((r) => r.played === 6)).toBe(true);
		}
		const a = rows.filter((r) => r.group === "A");
		expect(a.find((r) => r.position === 1)?.team.name).toBe("Flamengo");
	});

	it("fixture: fases con sus rondas (previa 1-3, grupos 1-6, eliminatorias 1-3, final 1)", async () => {
		const index = await getFixtureIndex(KEY);
		expect(Object.fromEntries(index.map((p) => [p.slug, p.rounds]))).toEqual({
			previa: [1, 2, 3],
			grupos: [1, 2, 3, 4, 5, 6],
			eliminatorias: [1, 2, 3],
			final: [1],
		});
		const octavos = await getRoundMatches("eliminatorias", 1, KEY);
		expect(octavos).toHaveLength(16);
		expect(octavos.filter((m) => m.leg === 1)).toHaveLength(8);
		expect(octavos.filter((m) => m.leg === 2)).toHaveLength(8);
		// La clave de catalogo (`libertadores`), no el slug de la liga en la base
		// (`conmebol-libertadores`): de ahi salen los enlaces de las tarjetas.
		expect(octavos.every((m) => m.competitionKey === KEY)).toBe(true);
		expect(octavos.some((m) => m.homePenalties != null)).toBe(true);
	});

	it("fixture por dia: usa la zona horaria de la competencia", async () => {
		const days = await getFixtureDays(KEY);
		expect(days.length).toBeGreaterThan(20);
		expect(days).toContain("2026-11-28");
		const final = await getDayMatches("2026-11-28", KEY);
		expect(final.map((m) => m.phaseSlug)).toContain("final");
	});

	it("llaves: octavos a final con la final como ronda 4", async () => {
		const matches = await getCupKnockoutMatches(KEY);
		expect(matches).toHaveLength(29);
		expect(matches.filter((m) => m.round === 4)).toHaveLength(1);
		expect(matches.filter((m) => m.phaseSlug === "previa")).toHaveLength(0);
		const bracket = buildBracket(matches);
		expect(bracket.rounds.map((r) => r.nodes.length)).toEqual([8, 4, 2, 1]);
		expect(bracket.rounds.every((r) => r.nodes.every((n) => n.match))).toBe(
			true,
		);
		const final = bracket.rounds[3].nodes[0];
		expect(final.match?.home.name).toBe("Palmeiras");
		expect(final.advance.teamId).toBe(final.match?.homeId);
	});
});
