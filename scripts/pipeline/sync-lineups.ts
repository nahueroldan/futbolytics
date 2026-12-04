import type { Pool } from "pg";
import { withTransaction } from "./lib/db";
import { type HttpClient, HttpError, SourceDisabledError } from "./lib/http";
import { checkLineupInvariants } from "./lineup-invariants";
import type { CompetitionProfile } from "./profiles/types";
import {
	fetchSummary,
	type LineupSnapshot,
	normalizeLineups,
	type TeamLineup,
} from "./sources/espn-lineup";
import { SourceError } from "./sources/types";
import { saveArtifact } from "./sync-log";
import { recordIssue } from "./write";
import { applyLineup } from "./write-lineup";

/**
 * Tope de la etapa de alineaciones dentro del job (timeout de 10 min): 60 partidos
 * son ~2-3 min con el intervalo minimo de 2 s. Si algo va lento se corta y los
 * partidos que faltan siguen en la proxima corrida.
 */
export const LINEUPS_BUDGET_MS = 4 * 60_000;

/** Cuantos nombres de jugadores creados se listan en el resumen. */
const CREATED_PLAYERS_LISTED = 10;

export const LINEUP_ISSUE_KIND = "lineup_invalid";

export interface LineupSyncDeps {
	pool: Pool;
	http: HttpClient;
	now: () => Date;
	log: (msg: string) => void;
	artifactsDir?: string;
	/** Reloj para el tope de tiempo (inyectable en tests). */
	clock?: () => number;
	budgetMs?: number;
}

export interface LineupSyncResult {
	/** Partidos terminados sin alineacion completa que quedaron elegidos (<= tope). */
	candidates: number;
	/** Partidos terminados sin alineacion en total (incluye los que exceden el tope). */
	missingTotal: number;
	/** Partidos con al menos un equipo escrito. */
	matchesWritten: number;
	teamsCreated: number;
	teamsUpdated: number;
	/** Partidos sin alineacion publicada (o sin terminar en ESPN): se reintentan solos. */
	matchesPending: number;
	/** Partidos con algun equipo invalido: quedaron con incidencia `lineup_invalid`. */
	matchesInvalid: number;
	/** Partidos que no se pudieron leer o escribir (red, 404, SQL): sin incidencia. */
	matchesFailed: number;
	/** Jugadores creados desde la alineacion (no estaban en `players`). */
	playersCreated: Array<{ externalId: string; name: string; team: string }>;
	/** Se corto por 403/429/fuente desactivada o por el tope de tiempo. */
	aborted: boolean;
	warnings: string[];
}

const describe = (e: unknown) => (e instanceof Error ? e.message : String(e));

interface Candidate {
	id: string;
	home_team_id: string;
	away_team_id: string;
	event_id: string;
	home_slug: string;
	away_slug: string;
}

/**
 * Sincroniza alineaciones y stats por partido de la temporada actual de la
 * competencia (ESPN `summary?event=`, ver `espn-lineup.ts`).
 *
 * Que partidos: `finished`, con mapping de partido de ESPN, a los que les falte la
 * alineacion de algun equipo (`match_lineups`), como mucho `limit` por corrida. Se
 * priorizan los mas recientes (asi la "ultima formacion" de cada equipo aparece
 * rapido) y al final los que ya tienen una incidencia abierta, para que un partido
 * invalido que ESPN no corrige no se coma el cupo de los demas.
 *
 * Un partido por transaccion. Cada equipo se valida por separado
 * (`lineup-invariants.ts`): los validos se escriben, los invalidos se omiten
 * enteros (nunca parcial) y dejan UNA incidencia `lineup_invalid` por partido
 * (con `league_id`) que se cierra sola cuando el partido queda bien. Una
 * alineacion que ESPN todavia no publico (o un partido no terminado en ESPN) no
 * genera incidencia: se reintenta en la proxima corrida.
 */
/**
 * Un partido aislado con alineacion invalida (p. ej. ESPN publica al mismo jugador
 * en los dos equipos) es un defecto del dato de origen que no podemos corregir:
 * queda registrado como incidencia `lineup_invalid` y como aviso, pero no debe
 * alertar todos los dias. Es sistemico (alerta) si son al menos 3 partidos y el
 * 20 % o mas de los que se intentaron escribir.
 */
export function lineupInvalidIsSystemic(
	r: Pick<LineupSyncResult, "matchesInvalid" | "matchesWritten">,
): boolean {
	const attempted = r.matchesInvalid + r.matchesWritten;
	return r.matchesInvalid >= 3 && r.matchesInvalid / attempted >= 0.2;
}

export async function syncLineups(
	profile: CompetitionProfile,
	target: { leagueId: string; seasonYear: number },
	deps: LineupSyncDeps,
	opts: { limit: number },
): Promise<LineupSyncResult> {
	const { pool, log } = deps;
	const result: LineupSyncResult = {
		candidates: 0,
		missingTotal: 0,
		matchesWritten: 0,
		teamsCreated: 0,
		teamsUpdated: 0,
		matchesPending: 0,
		matchesInvalid: 0,
		matchesFailed: 0,
		playersCreated: [],
		aborted: false,
		warnings: [],
	};
	if (opts.limit <= 0) return result;

	const missing = `
		f.status = 'finished'
		AND (NOT EXISTS (SELECT 1 FROM match_lineups ml
		                  WHERE ml.fixture_id = f.id AND ml.team_id = f.home_team_id)
		  OR NOT EXISTS (SELECT 1 FROM match_lineups ml
		                  WHERE ml.fixture_id = f.id AND ml.team_id = f.away_team_id))`;

	const { rows } = await pool.query(
		`SELECT f.id, f.home_team_id, f.away_team_id, sm.external_id AS event_id,
		        th.slug AS home_slug, ta.slug AS away_slug,
		        count(*) OVER () AS total,
		        EXISTS (SELECT 1 FROM data_quality_issues i
		                 WHERE i.kind = $4 AND i.source = 'espn' AND i.entity_type = 'fixture'
		                   AND i.entity_id = f.id::text AND i.league_id = $1
		                   AND i.resolved_at IS NULL) AS flagged
		   FROM fixtures f
		   JOIN seasons s ON s.id = f.season_id
		   JOIN teams th ON th.id = f.home_team_id
		   JOIN teams ta ON ta.id = f.away_team_id
		   JOIN source_mappings sm ON sm.source = 'espn' AND sm.entity_type = 'fixture'
		        AND sm.internal_id = f.id
		  WHERE s.league_id = $1 AND s.year_start = $2 AND ${missing}
		  ORDER BY flagged, f.match_date DESC, f.id
		  LIMIT $3`,
		[target.leagueId, target.seasonYear, opts.limit, LINEUP_ISSUE_KIND],
	);
	const candidates = rows as Array<Candidate & { total: string }>;
	result.candidates = candidates.length;
	result.missingTotal = candidates.length > 0 ? Number(candidates[0].total) : 0;

	// Partidos terminados sin mapping de ESPN: no hay forma de pedirlos.
	const unmapped = Number(
		(
			await pool.query(
				`SELECT count(*) AS n
				   FROM fixtures f
				   JOIN seasons s ON s.id = f.season_id
				  WHERE s.league_id = $1 AND s.year_start = $2 AND ${missing}
				    AND NOT EXISTS (SELECT 1 FROM source_mappings sm
				                     WHERE sm.source = 'espn' AND sm.entity_type = 'fixture'
				                       AND sm.internal_id = f.id)`,
				[target.leagueId, target.seasonYear],
			)
		).rows[0].n,
	);
	if (unmapped > 0)
		result.warnings.push(
			`alineaciones: ${unmapped} partido(s) terminados sin mapping de ESPN (no se pueden pedir)`,
		);

	const clock = deps.clock ?? Date.now;
	const started = clock();
	const budget = deps.budgetMs ?? LINEUPS_BUDGET_MS;

	for (let i = 0; i < candidates.length; i++) {
		const match = candidates[i];
		if (clock() - started > budget) {
			result.aborted = true;
			result.warnings.push(
				`alineaciones: tope de ${Math.round(budget / 1000)} s alcanzado, ${candidates.length - i} partido(s) sin sincronizar (siguen en la proxima corrida)`,
			);
			break;
		}

		let raw: unknown;
		try {
			raw = await fetchSummary(
				deps.http,
				profile.espn.leagueSlug,
				match.event_id,
			);
		} catch (e) {
			const blocked =
				e instanceof SourceDisabledError ||
				(e instanceof HttpError && (e.status === 403 || e.status === 429));
			if (blocked) {
				// Nunca se reintenta ni se cambia de identidad: se corta la etapa.
				result.aborted = true;
				result.warnings.push(
					`alineaciones: ${describe(e)}; se corta la etapa (${candidates.length - i} partido(s) sin sincronizar)`,
				);
				break;
			}
			result.matchesFailed++;
			result.warnings.push(`alineaciones ${match.event_id}: ${describe(e)}`);
			continue;
		}

		try {
			await processMatch(raw, match, target, deps, result);
		} catch (e) {
			// Validacion (zod) o escritura: la transaccion del partido ya hizo ROLLBACK.
			const issues = e instanceof SourceError ? e.issues : [];
			const file = saveArtifact(
				`espn-summary-${match.event_id}`,
				e instanceof SourceError ? e.raw : raw,
				deps.artifactsDir,
			);
			result.matchesInvalid++;
			result.warnings.push(
				`alineaciones ${match.home_slug}-${match.away_slug} (${match.event_id}): omitido: ${[describe(e), ...issues].join("; ")}`,
			);
			await withTransaction(pool, (client) =>
				recordIssue(client, {
					leagueId: target.leagueId,
					kind: LINEUP_ISSUE_KIND,
					entityType: "fixture",
					entityId: match.id,
					source: "espn",
					details: {
						eventId: match.event_id,
						error: describe(e),
						issues,
						artifact: file,
					},
				}),
			);
		}
	}

	const listed = result.playersCreated
		.slice(0, CREATED_PLAYERS_LISTED)
		.map((p) => `${p.name} (ESPN ${p.externalId}, ${p.team})`)
		.join("; ");
	result.warnings.unshift(
		`alineaciones: ${result.matchesWritten}/${result.candidates} partidos procesados (${result.teamsCreated} alineaciones nuevas, ${result.teamsUpdated} corregidas), ${result.matchesPending} pendientes (sin alineacion publicada), ${result.matchesInvalid} omitidos por invalidos, ${result.matchesFailed} con error, ${result.playersCreated.length} jugadores creados, ${Math.max(0, result.missingTotal - result.candidates)} partidos mas esperan cupo`,
	);
	if (result.playersCreated.length > 0)
		result.warnings.push(
			`alineaciones: jugadores creados desde la alineacion (no estaban en el plantel): ${listed}${result.playersCreated.length > CREATED_PLAYERS_LISTED ? `, y ${result.playersCreated.length - CREATED_PLAYERS_LISTED} mas` : ""}`,
		);
	log(result.warnings[0]);
	return result;
}

/** Valida y escribe un partido en UNA transaccion. Lanza ante forma invalida o error de SQL. */
async function processMatch(
	raw: unknown,
	match: Candidate,
	target: { leagueId: string; seasonYear: number },
	deps: LineupSyncDeps,
	result: LineupSyncResult,
): Promise<void> {
	const { pool } = deps;
	const snapshot = normalizeLineups(raw, match.event_id);

	// Equipos del partido por id de ESPN, solo via source_mappings.
	const extByTeam = new Map<string, string>(
		(
			await pool.query(
				`SELECT internal_id, external_id FROM source_mappings
				  WHERE source = 'espn' AND entity_type = 'team' AND internal_id = ANY($1::uuid[])`,
				[[match.home_team_id, match.away_team_id]],
			)
		).rows.map((r) => [r.internal_id as string, r.external_id as string]),
	);

	// El partido todavia no termino para ESPN: se reintenta (sin incidencia).
	if (snapshot.completed === false) {
		result.matchesPending++;
		return;
	}

	const invalid: Array<{ teamExtId: string | null; errors: string[] }> = [];
	const toWrite: Array<{ teamId: string; team: TeamLineup; slug: string }> = [];
	const matchErrors = matchLevelErrors(snapshot, match, extByTeam);
	if (matchErrors.length > 0)
		invalid.push({ teamExtId: null, errors: matchErrors });

	const sides = [
		{ teamId: match.home_team_id, slug: match.home_slug },
		{ teamId: match.away_team_id, slug: match.away_slug },
	];
	let pending = 0;
	if (matchErrors.length === 0) {
		const crossDuplicates = duplicatedAcrossTeams(snapshot.teams);
		for (const side of sides) {
			const ext = extByTeam.get(side.teamId);
			const team = snapshot.teams.find((t) => t.teamExtId === ext);
			if (!team || (!team.published && team.issues.length === 0)) {
				pending++; // ESPN todavia no publico la alineacion de este equipo
				continue;
			}
			const inv = checkLineupInvariants(team);
			const errors = [...inv.errors];
			if (crossDuplicates.size > 0)
				errors.push(
					`jugadores en los dos equipos: ${[...crossDuplicates].slice(0, 5).join(", ")}`,
				);
			if (errors.length > 0) invalid.push({ teamExtId: ext ?? null, errors });
			else toWrite.push({ teamId: side.teamId, team, slug: side.slug });
		}
	}

	const artifact =
		invalid.length > 0
			? saveArtifact(`espn-summary-${match.event_id}`, raw, deps.artifactsDir)
			: undefined;

	const written = await withTransaction(pool, async (client) => {
		const out = {
			created: 0,
			updated: 0,
			players: [] as LineupSyncResult["playersCreated"],
		};
		for (const { teamId, team, slug } of toWrite) {
			const w = await applyLineup(client, team.players, {
				leagueId: target.leagueId,
				fixtureId: match.id,
				teamId,
				formation: team.formation as string,
			});
			if (w.outcome === "created") out.created++;
			if (w.outcome === "updated") out.updated++;
			out.players.push(...w.playersCreated.map((p) => ({ ...p, team: slug })));
		}
		if (invalid.length > 0)
			await recordIssue(client, {
				leagueId: target.leagueId,
				kind: LINEUP_ISSUE_KIND,
				entityType: "fixture",
				entityId: match.id,
				source: "espn",
				details: { eventId: match.event_id, teams: invalid, artifact },
			});
		else
			await client.query(
				`UPDATE data_quality_issues SET resolved_at = now()
				  WHERE kind = $1 AND source = 'espn' AND entity_type = 'fixture'
				    AND entity_id = $2 AND league_id = $3 AND resolved_at IS NULL`,
				[LINEUP_ISSUE_KIND, match.id, target.leagueId],
			);
		return out;
	});

	result.teamsCreated += written.created;
	result.teamsUpdated += written.updated;
	result.playersCreated.push(...written.players);
	if (written.created + written.updated > 0) result.matchesWritten++;
	if (invalid.length > 0) {
		result.matchesInvalid++;
		result.warnings.push(
			`alineaciones ${match.home_slug}-${match.away_slug} (${match.event_id}): omitido: ${invalid.flatMap((i) => i.errors).join("; ")}`,
		);
	} else if (toWrite.length === 0 && pending > 0) {
		result.matchesPending++;
	}
}

/** Errores que invalidan el partido entero: respuesta cruzada o equipos que no son los del partido. */
function matchLevelErrors(
	snapshot: LineupSnapshot,
	match: Candidate,
	extByTeam: Map<string, string>,
): string[] {
	const errors: string[] = [];
	if (
		snapshot.payloadEventId !== null &&
		snapshot.payloadEventId !== match.event_id
	)
		errors.push(
			`la respuesta es del evento ${snapshot.payloadEventId}, se pidio ${match.event_id}`,
		);
	const expected = new Set(
		[match.home_team_id, match.away_team_id].map((id) => extByTeam.get(id)),
	);
	const seen = new Set<string>();
	for (const t of snapshot.teams) {
		if (t.teamExtId === null) continue;
		if (!expected.has(t.teamExtId))
			errors.push(`equipo ${t.teamExtId} de ESPN no es del partido`);
		if (seen.has(t.teamExtId)) errors.push(`equipo ${t.teamExtId} repetido`);
		seen.add(t.teamExtId);
	}
	return errors;
}

/** Ids de ESPN presentes en las alineaciones de los dos equipos a la vez. */
function duplicatedAcrossTeams(teams: TeamLineup[]): Set<string> {
	const seen = new Set<string>();
	const dup = new Set<string>();
	for (const t of teams) {
		const own = new Set(t.players.map((p) => p.externalId));
		for (const id of own) {
			if (seen.has(id)) dup.add(id);
			seen.add(id);
		}
	}
	return dup;
}
