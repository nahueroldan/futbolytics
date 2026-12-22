import { readFileSync } from "node:fs";
import path from "node:path";
import { Pool, type PoolClient } from "pg";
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
import type {
	NormalizedFixture,
	NormalizedStanding,
	SourceSnapshot,
} from "../../scripts/pipeline/sources/types";
import { applyMatchEvents, applySnapshot } from "../../scripts/pipeline/write";
import { loadTeamMappings, seedMappings } from "../../scripts/seed-mappings";
import {
	COPAS_AR,
	DIVISIONES_AR,
	EQUIPOS,
	EQUIPOS_TODOS,
	PARTIDOS,
	type PartidoSeed,
	PROMEDIOS_TOTALES,
	ZONA,
} from "./datos";
import {
	PARTIDOS_CAMPEONES,
	PROMEDIOS_TOTALES_CERRADA,
} from "./datos-campeones";
import { ALINEACIONES, PLANTELES } from "./plantel-datos";

/**
 * Carga la base de prueba E2E. Reutiliza lo que ya usan los tests de integracion:
 * db/seeds/lpf-phases.sql (liga, temporadas y fases), `seedMappings` (equipos) y
 * `applySnapshot` (la misma escritura que el pipeline real).
 *
 * Requiere `DATABASE_URL` EXPLICITA y local (localhost/127.0.0.1): nunca lee
 * .env.local y se niega a correr contra un host remoto (Neon).
 * Uso: DATABASE_URL=postgres://... npx tsx tests/e2e/seed.ts
 */
function urlLocal(): string {
	const url = process.env.DATABASE_URL;
	if (!url) throw new Error("DATABASE_URL requerida (base local de prueba)");
	const host = new URL(url).hostname;
	if (!["localhost", "127.0.0.1", "::1", "[::1]", ""].includes(host))
		throw new Error(
			`El seed E2E solo corre contra una base local, no contra "${host}"`,
		);
	return url;
}

function snapshot(partidos: readonly PartidoSeed[]): SourceSnapshot {
	const ext = (i: number) => EQUIPOS[i].espnId;
	const fixtures: NormalizedFixture[] = partidos.map((p, i) => ({
		externalId: `e2e-fx-${i}`,
		homeTeamExtId: ext(p.local),
		awayTeamExtId: ext(p.visitante),
		kickoffUtc: p.kickoffUtc,
		round: p.ronda,
		phaseHint: p.fase,
		status: p.resultado ? "finished" : "scheduled",
		homeScore: p.resultado?.[0] ?? null,
		awayScore: p.resultado?.[1] ?? null,
		...(p.penales
			? { homePenalties: p.penales[0], awayPenalties: p.penales[1] }
			: {}),
		...(p.eventos
			? {
					events: p.eventos.map((e, n) => ({
						externalId: `e2e-fx-${i}:${n}`,
						seq: n,
						type: e.tipo,
						teamExtId: ext(e.equipo === "local" ? p.local : p.visitante),
						minute: e.minuto,
						minuteExtra: e.extra ?? null,
						playerName: e.jugador,
						jersey: e.dorsal,
					})),
				}
			: {}),
	}));

	// Posiciones de cada fase de zonas presente, calculadas desde los partidos terminados.
	const standings: NormalizedStanding[] = [];
	const zonas = [
		...new Set(
			partidos.map((p) => p.fase).filter((f) => !f.endsWith("-playoffs")),
		),
	];
	for (const fase of zonas) {
		const filas = EQUIPOS.map((_, i) => ({ i, pj: 0, pts: 0, gf: 0, gc: 0 }));
		for (const p of partidos) {
			if (p.fase !== fase || !p.resultado) continue;
			const [h, a] = p.resultado;
			for (const [t, gf, gc] of [
				[p.local, h, a],
				[p.visitante, a, h],
			] as const) {
				const f = filas[t];
				f.pj++;
				f.gf += gf;
				f.gc += gc;
				f.pts += gf > gc ? 3 : gf === gc ? 1 : 0;
			}
		}
		standings.push(
			...filas.map((f) => ({
				phaseHint: fase,
				group: ZONA(f.i),
				teamExtId: ext(f.i),
				position: null,
				played: f.pj,
				points: f.pts,
				won: null,
				drawn: null,
				lost: null,
				goalsFor: f.gf,
				goalsAgainst: f.gc,
			})),
		);
	}

	return {
		source: "espn",
		fetchedAt: new Date().toISOString(),
		fixtures,
		standings,
		relegation: [],
		warnings: [],
		raw: [{ synthetic: true, e2e: true }],
	};
}

/**
 * Plantel (players + player_team_seasons vigentes) y alineaciones con stats
 * (match_lineups + match_lineup_players) de los equipos de PLANTELES. Escribe
 * las mismas tablas que el pipeline real; no usa nacionalidad ni fotos.
 */
async function seedPlantel(c: PoolClient, leagueId: string): Promise<void> {
	const season = await c.query(
		`SELECT id FROM seasons WHERE league_id = $1 AND is_current ORDER BY year_start DESC LIMIT 1`,
		[leagueId],
	);
	const seasonId = season.rows[0].id as string;
	const teamId = async (i: number) =>
		(
			await c.query(
				`SELECT internal_id FROM source_mappings WHERE source = 'espn' AND entity_type = 'team' AND external_id = $1`,
				[EQUIPOS[i].espnId],
			)
		).rows[0].internal_id as string;

	const playerIds = new Map<string, string>();
	for (const [key, plantel] of Object.entries(PLANTELES)) {
		const team = await teamId(Number(key));
		for (const [n, j] of plantel.entries()) {
			const { rows } = await c.query(
				`INSERT INTO players (slug, team_id, name, short_name, shirt_number, date_of_birth, height_cm, weight_kg, position)
				 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
				[
					`e2e-${key}-${n}`,
					team,
					j.nombre,
					j.corto,
					j.dorsal,
					j.nacimiento,
					j.altura,
					j.peso,
					j.grupo,
				],
			);
			playerIds.set(`${key}:${n}`, rows[0].id as string);
			await c.query(
				`INSERT INTO player_team_seasons (player_id, team_id, season_id, shirt_number, position_code, is_current)
				 VALUES ($1, $2, $3, $4, $5, true)`,
				[rows[0].id, team, seasonId, j.dorsal, j.grupo],
			);
		}
	}

	for (const a of ALINEACIONES) {
		const team = await teamId(a.equipo);
		const fx = await c.query(
			`SELECT internal_id FROM source_mappings WHERE source = 'espn' AND entity_type = 'fixture' AND external_id = $1`,
			[`e2e-fx-${a.partido}`],
		);
		const fixtureId = fx.rows[0].internal_id as string;
		await c.query(
			`INSERT INTO match_lineups (fixture_id, team_id, formation) VALUES ($1, $2, $3)`,
			[fixtureId, team, a.formacion],
		);
		const insert = (
			jugador: number,
			p: {
				starter: boolean;
				place: number | null;
				code: string;
				minutes: number;
				inMin: number | null;
				outMin: number | null;
				goles?: number;
				asistencias?: number;
				amarillas?: number;
				rojas?: number;
				remates?: number;
				atajadas?: number;
			},
		) => {
			const j = PLANTELES[a.equipo][jugador];
			return c.query(
				`INSERT INTO match_lineup_players
				   (fixture_id, team_id, player_id, is_starter, formation_place, position_code, position_group,
				    shirt_number, minutes, subbed_in_minute, subbed_out_minute, goals, assists, yellow_cards,
				    red_cards, shots, saves)
				 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)`,
				[
					fixtureId,
					team,
					playerIds.get(`${a.equipo}:${jugador}`),
					p.starter,
					p.place,
					p.code,
					j.grupo,
					j.dorsal,
					p.minutes,
					p.inMin,
					p.outMin,
					p.goles ?? 0,
					p.asistencias ?? 0,
					p.amarillas ?? 0,
					p.rojas ?? 0,
					p.remates ?? 0,
					p.atajadas ?? 0,
				],
			);
		};
		for (const t of a.titulares)
			await insert(t.jugador, {
				...t,
				starter: true,
				place: t.lugar,
				code: t.codigo,
				minutes: t.salioMin ?? 90,
				inMin: null,
				outMin: t.salioMin ?? null,
			});
		for (const s of a.suplentes)
			await insert(s.jugador, {
				...s,
				starter: false,
				place: null,
				code: s.codigo,
				minutes: 90 - s.entroMin,
				inMin: s.entroMin,
				outMin: null,
			});
	}
}

/**
 * Datos de /promedios: equipos historicos, temporadas 2024/2027 y reglamento
 * (db/seeds/lpf-promedios.sql, misma sentencia que la migracion de produccion) y
 * los totales de 2024 y 2025 de PROMEDIOS_TOTALES en `relegation_season_totals`.
 */
async function seedPromedios(
	c: PoolClient,
	opciones: {
		totales?: typeof PROMEDIOS_TOTALES;
		/** false = deja el reglamento 2026 sin verificar (estado previo a la verificacion). */
		verificado: boolean;
	},
): Promise<void> {
	await c.query(
		readFileSync(path.resolve("db/seeds/lpf-promedios.sql"), "utf8"),
	);
	// El seed trae el reglamento 2026 verificado (como produccion). El estado `curso` de
	// siempre lo deja SIN verificar para seguir cubriendo el aviso "Reglas en verificacion";
	// el estado `campeones` (temporada cerrada) lo deja verificado.
	if (!opciones.verificado)
		await c.query(
			`UPDATE season_rules r SET verified_at = NULL
			   FROM seasons s WHERE s.id = r.season_id AND s.name = '2026'`,
		);
	for (const [slug, porAnio] of Object.entries(
		opciones.totales ?? PROMEDIOS_TOTALES,
	)) {
		for (const [anio, [puntos, pj]] of Object.entries(porAnio)) {
			const r = await c.query(
				`INSERT INTO relegation_season_totals (team_id, season_id, points, played, source)
				 SELECT t.id, s.id, $3, $4, 'e2e-seed'
				   FROM teams t, seasons s
				   JOIN leagues l ON l.id = s.league_id AND l.slug = 'liga-profesional'
				  WHERE t.slug = $1 AND s.name = $2
				 ON CONFLICT (team_id, season_id) DO UPDATE SET points = $3, played = $4`,
				[slug, anio, puntos, pj],
			);
			if (r.rowCount !== 1)
				throw new Error(
					`totales de promedios sin equipo/temporada: ${slug} ${anio}`,
				);
		}
	}
}

/**
 * Copa Libertadores 2026 con las capturas REALES de ESPN (tests/fixtures/sources):
 * los 40 clubes no argentinos (los 7 argentinos ya estan en la LPF), 155 partidos
 * (previas, 96 de grupos, ida y vuelta con penales y la final) y las tablas de los
 * 8 grupos. Mismo camino que el pipeline real (`normalizeScoreboard` + `applySnapshot`).
 * La liga, la temporada y las fases salen de la migracion de datos de referencia.
 */
async function seedLibertadores(c: PoolClient): Promise<void> {
	await seedMappings(
		c,
		loadTeamMappings("db/seeds/team_mappings_conmebol.json"),
	);
	const leer = (archivo: string) =>
		JSON.parse(
			readFileSync(path.resolve("tests/fixtures/sources", archivo), "utf8"),
		);
	const warnings: string[] = [];
	const snap: SourceSnapshot = {
		source: "espn",
		fetchedAt: new Date().toISOString(),
		fixtures: normalizeScoreboard(
			espnScoreboardSchema.parse(
				leer("espn-libertadores-scoreboard-2026.json"),
			),
			warnings,
			CONMEBOL_LIBERTADORES,
		),
		standings: normalizeStandings(
			espnStandingsSchema.parse(leer("espn-libertadores-standings-2026.json")),
			"grupos",
		),
		relegation: [],
		warnings,
		raw: [{ synthetic: true, e2e: true }],
	};
	const { rows } = await c.query(
		`SELECT id FROM leagues WHERE scope = 'conmebol' AND slug = 'conmebol-libertadores'`,
	);
	if (rows.length !== 1)
		throw new Error(
			"falta la liga conmebol-libertadores (correr las migraciones)",
		);
	const leagueId = rows[0].id as string;
	const r = await applySnapshot(c, snap, {
		policy: "primary",
		seasonYear: 2026,
		leagueId,
	});
	await applyMatchEvents(c, snap, { seasonYear: 2026, leagueId });
	if (r.inserted !== snap.fixtures.length || r.skippedInvalid > 0)
		throw new Error(`seed Libertadores incompleto: ${JSON.stringify(r)}`);
}

/**
 * Copas argentinas de eliminacion directa (Copa Argentina, Supercopa y Trofeo de
 * Campeones) con partidos SINTETICOS entre equipos de la LPF (ya mapeados). Sin
 * grupos ni tablas: la Copa Argentina trae dos octavos terminados y uno programado
 * (ronda 3 de `eliminatorias`), la Supercopa una final jugada y el Trofeo una final
 * programada. La liga, la temporada y las fases salen de la migracion de referencia.
 */
async function seedCopasArgentinas(c: PoolClient): Promise<void> {
	for (const copa of COPAS_AR) {
		const { rows } = await c.query(
			`SELECT id FROM leagues WHERE scope = 'ar' AND slug = $1`,
			[copa.leagueSlug],
		);
		if (rows.length !== 1)
			throw new Error(
				`falta la liga ${copa.leagueSlug} (correr las migraciones)`,
			);
		const leagueId = rows[0].id as string;
		const snap: SourceSnapshot = {
			source: "espn",
			fetchedAt: new Date().toISOString(),
			fixtures: copa.partidos.map((p, i) => ({
				externalId: `e2e-${copa.leagueSlug}-${i}`,
				homeTeamExtId: EQUIPOS[p.local].espnId,
				awayTeamExtId: EQUIPOS[p.visitante].espnId,
				kickoffUtc: p.kickoffUtc,
				round: p.ronda,
				phaseHint: copa.fase,
				status: p.resultado ? "finished" : "scheduled",
				homeScore: p.resultado?.[0] ?? null,
				awayScore: p.resultado?.[1] ?? null,
			})),
			standings: [],
			relegation: [],
			warnings: [],
			raw: [{ synthetic: true, e2e: true }],
		};
		const r = await applySnapshot(c, snap, {
			policy: "primary",
			seasonYear: 2026,
			leagueId,
		});
		if (r.inserted !== snap.fixtures.length || r.skippedInvalid > 0)
			throw new Error(
				`seed ${copa.leagueSlug} incompleto: ${JSON.stringify(r)}`,
			);
	}
}

/**
 * Divisiones argentinas (Primera Nacional y Primera B) con partidos SINTETICOS entre
 * equipos de la LPF (ya mapeados): posiciones por zona (PN: A y B; B: una sola tabla,
 * grupo "B" como en ESPN), un reducido / playoffs de ascenso a ida y vuelta. La liga,
 * la temporada y las fases (con `legs = 2` en reducido y ascenso) salen de las migraciones.
 */
async function seedDivisionesArgentinas(c: PoolClient): Promise<void> {
	for (const div of DIVISIONES_AR) {
		const { rows } = await c.query(
			`SELECT id FROM leagues WHERE scope = 'ar' AND slug = $1`,
			[div.leagueSlug],
		);
		if (rows.length !== 1)
			throw new Error(
				`falta la liga ${div.leagueSlug} (correr las migraciones)`,
			);
		const leagueId = rows[0].id as string;
		const filas = EQUIPOS.map((_, i) => ({ i, pj: 0, pts: 0, gf: 0, gc: 0 }));
		for (const p of div.partidos) {
			if (p.fase !== "zonas" || !p.resultado) continue;
			const [h, a] = p.resultado;
			for (const [t, gf, gc] of [
				[p.local, h, a],
				[p.visitante, a, h],
			] as const) {
				filas[t].pj += 1;
				filas[t].gf += gf;
				filas[t].gc += gc;
				filas[t].pts += gf > gc ? 3 : gf === gc ? 1 : 0;
			}
		}
		const snap: SourceSnapshot = {
			source: "espn",
			fetchedAt: new Date().toISOString(),
			fixtures: div.partidos.map((p, i) => ({
				externalId: `e2e-${div.leagueSlug}-${i}`,
				homeTeamExtId: EQUIPOS[p.local].espnId,
				awayTeamExtId: EQUIPOS[p.visitante].espnId,
				kickoffUtc: p.kickoffUtc,
				round: p.ronda,
				phaseHint: p.fase,
				status: p.resultado ? "finished" : "scheduled",
				homeScore: p.resultado?.[0] ?? null,
				awayScore: p.resultado?.[1] ?? null,
				leg: p.leg,
				tieKey: p.tieKey,
			})),
			standings: filas.map((f) => ({
				phaseHint: "zonas",
				group: div.zonas[f.i],
				teamExtId: EQUIPOS[f.i].espnId,
				position: null,
				played: f.pj,
				points: f.pts,
				won: null,
				drawn: null,
				lost: null,
				goalsFor: f.gf,
				goalsAgainst: f.gc,
			})),
			relegation: [],
			warnings: [],
			raw: [{ synthetic: true, e2e: true }],
		};
		const r = await applySnapshot(c, snap, {
			policy: "primary",
			seasonYear: 2026,
			leagueId,
		});
		if (r.inserted !== snap.fixtures.length || r.skippedInvalid > 0)
			throw new Error(
				`seed ${div.leagueSlug} incompleto: ${JSON.stringify(r)}`,
			);
	}
}

/**
 * Estados de la base de prueba. `curso` (el de siempre): Apertura en fase de zonas,
 * con plantel y promedios. `campeones`: temporada terminada (ambas fases de zonas y
 * ambos playoffs con final decidida); lo usa tests/e2e/inicio-campeones.spec.ts en
 * su propia base y su propio servidor (ver playwright.config.ts). Se elige con
 * `E2E_ESTADO=campeones`.
 */
type Estado = "curso" | "campeones";

async function seedE2E(pool: Pool, estado: Estado): Promise<void> {
	const partidos = estado === "campeones" ? PARTIDOS_CAMPEONES : PARTIDOS;
	await withTransaction(pool, async (c) => {
		await c.query(
			readFileSync(path.resolve("db/seeds/lpf-phases.sql"), "utf8"),
		);
		await seedMappings(c, { teams: EQUIPOS_TODOS });
		const snap = snapshot(partidos);
		const { rows } = await c.query(
			`SELECT id FROM leagues WHERE scope = 'ar' AND slug = 'liga-profesional'`,
		);
		const leagueId = rows[0].id as string;
		const r = await applySnapshot(c, snap, {
			policy: "primary",
			seasonYear: 2026,
			leagueId,
		});
		await applyMatchEvents(c, snap, { seasonYear: 2026, leagueId });
		// Los 30 equipos participan de la temporada (el carrusel de /equipos lista los de season_teams).
		await c.query(
			`INSERT INTO season_teams (season_id, team_id)
			 SELECT s.id, t.id
			   FROM seasons s, teams t
			  WHERE s.league_id = $1 AND s.is_current AND t.slug = ANY($2::text[])
			 ON CONFLICT DO NOTHING`,
			[leagueId, EQUIPOS_TODOS.map((e) => e.slug)],
		);
		if (estado === "curso") {
			await seedPlantel(c, leagueId);
			await seedPromedios(c, { verificado: false });
			await seedLibertadores(c);
			await seedCopasArgentinas(c);
			await seedDivisionesArgentinas(c);
		} else {
			// Temporada cerrada: promedios con EL ULTIMO EN AMBAS TABLAS (ver PROMEDIOS_TOTALES_CERRADA).
			await seedPromedios(c, {
				totales: PROMEDIOS_TOTALES_CERRADA,
				verificado: true,
			});
		}
		if (r.inserted !== partidos.length || r.skippedInvalid > 0)
			throw new Error(`seed E2E incompleto: ${JSON.stringify(r)}`);
	});
}

async function main() {
	const pool = new Pool({ connectionString: urlLocal(), max: 2 });
	try {
		const estado: Estado =
			process.env.E2E_ESTADO === "campeones" ? "campeones" : "curso";
		await seedE2E(pool, estado);
		console.log(
			`seed E2E (${estado}) ok: ${EQUIPOS_TODOS.length} equipos (${EQUIPOS.length} con partidos)`,
		);
	} finally {
		await pool.end();
	}
}

main().catch((e) => {
	console.error(e instanceof Error ? e.message : e);
	process.exit(1);
});
