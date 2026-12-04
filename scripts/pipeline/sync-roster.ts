import type { Pool } from "pg";
import { withTransaction } from "./lib/db";
import { type HttpClient, HttpError, SourceDisabledError } from "./lib/http";
import type { CompetitionProfile } from "./profiles/types";
import { checkRosterInvariants } from "./roster-invariants";
import { fetchRoster, normalizeRoster } from "./sources/espn-roster";
import { SourceError } from "./sources/types";
import { saveArtifact } from "./sync-log";
import { recordIssue } from "./write";
import { applyRoster } from "./write-roster";

/**
 * Tope de la etapa de plantel dentro del job (timeout de 10 min): 30 equipos son
 * ~60-80 s con el intervalo minimo de 2 s; si algo va lento se corta y los equipos
 * que faltan quedan para la proxima corrida `full`.
 */
export const ROSTER_BUDGET_MS = 5 * 60_000;

export interface RosterSyncDeps {
	pool: Pool;
	http: HttpClient;
	now: () => Date;
	log: (msg: string) => void;
	artifactsDir?: string;
	/** Reloj para el tope de tiempo (inyectable en tests). */
	clock?: () => number;
	budgetMs?: number;
}

export interface RosterSyncResult {
	/** Jugadores nuevos. */
	inserted: number;
	/** Jugadores existentes actualizados. */
	updated: number;
	left: number;
	moved: number;
	teamsTotal: number;
	teamsWritten: number;
	/** Equipos que no se escribieron (invalidos, error de red o corte). */
	teamsOmitted: number;
	/** Se corto por 403/429/fuente desactivada o por el tope de tiempo. */
	aborted: boolean;
	warnings: string[];
}

const describe = (e: unknown) => (e instanceof Error ? e.message : String(e));

/**
 * Sincroniza el plantel de TODOS los equipos de la temporada actual de la
 * competencia (los de `season_teams` con mapping de equipo de ESPN). Un equipo por
 * transaccion: si su roster falla la validacion se omite, queda una incidencia
 * `roster_invalid` (con `league_id`) y no se escribe nada de el.
 */
export async function syncRoster(
	profile: CompetitionProfile,
	target: { leagueId: string; seasonYear: number },
	deps: RosterSyncDeps,
): Promise<RosterSyncResult> {
	const { pool, log } = deps;
	const result: RosterSyncResult = {
		inserted: 0,
		updated: 0,
		left: 0,
		moved: 0,
		teamsTotal: 0,
		teamsWritten: 0,
		teamsOmitted: 0,
		aborted: false,
		warnings: [],
	};
	if (!profile.roster) {
		result.warnings.push(`plantel: ${profile.key} no lo declara en su perfil`);
		return result;
	}
	const limits = profile.roster;

	const season = await pool.query(
		`SELECT id FROM seasons WHERE league_id = $1 AND year_start = $2`,
		[target.leagueId, target.seasonYear],
	);
	if (season.rows.length === 0) {
		result.warnings.push(
			`plantel: no existe la temporada ${target.seasonYear}`,
		);
		return result;
	}
	const seasonId = season.rows[0].id as string;

	// Equipos de la liga (season_teams) con su id de ESPN, solo por mapping.
	const { rows: teams } = await pool.query(
		`SELECT t.id, t.slug, sm.external_id
		   FROM season_teams st
		   JOIN teams t ON t.id = st.team_id
		   JOIN source_mappings sm ON sm.internal_id = t.id
		        AND sm.source = 'espn' AND sm.entity_type = 'team'
		  WHERE st.season_id = $1
		  ORDER BY t.slug`,
		[seasonId],
	);
	result.teamsTotal = teams.length;
	if (teams.length === 0) {
		result.warnings.push(
			"plantel: ningun equipo de la temporada con mapping de ESPN (corre un sync full antes)",
		);
		return result;
	}

	const clock = deps.clock ?? Date.now;
	const started = clock();
	const budget = deps.budgetMs ?? ROSTER_BUDGET_MS;
	const today = deps.now().toISOString().slice(0, 10);

	const omit = async (
		team: { slug: string; external_id: string },
		reason: string,
		details: unknown,
		recordIncident: boolean,
	) => {
		result.teamsOmitted++;
		result.warnings.push(`plantel ${team.slug}: omitido: ${reason}`);
		if (recordIncident)
			await withTransaction(pool, (client) =>
				recordIssue(client, {
					leagueId: target.leagueId,
					kind: "roster_invalid",
					entityType: "team",
					entityId: team.external_id,
					source: "espn",
					details,
				}),
			);
	};

	for (let i = 0; i < teams.length; i++) {
		const team = teams[i] as { id: string; slug: string; external_id: string };
		if (clock() - started > budget) {
			const rest = teams.length - i;
			result.aborted = true;
			result.teamsOmitted += rest;
			result.warnings.push(
				`plantel: tope de ${Math.round(budget / 1000)} s alcanzado, ${rest} equipo(s) sin sincronizar (siguen en la proxima corrida)`,
			);
			break;
		}

		let raw: unknown;
		try {
			raw = await fetchRoster(
				deps.http,
				profile.espn.leagueSlug,
				team.external_id,
			);
		} catch (e) {
			const blocked =
				e instanceof SourceDisabledError ||
				(e instanceof HttpError && (e.status === 403 || e.status === 429));
			if (blocked) {
				// Nunca se reintenta ni se cambia de identidad: se corta la etapa.
				const rest = teams.length - i;
				result.aborted = true;
				result.teamsOmitted += rest;
				result.warnings.push(
					`plantel: ${describe(e)}; se corta la etapa (${rest} equipo(s) sin sincronizar)`,
				);
				break;
			}
			await omit(team, describe(e), null, false);
			continue;
		}

		try {
			const snapshot = normalizeRoster(raw, team.external_id, deps.now());
			const inv = checkRosterInvariants(snapshot, limits);
			if (inv.errors.length > 0) {
				const file = saveArtifact(
					`espn-roster-${team.external_id}`,
					raw,
					deps.artifactsDir,
				);
				await omit(
					team,
					inv.errors.join("; "),
					{ errors: inv.errors, artifact: file },
					true,
				);
				continue;
			}
			for (const w of inv.warnings)
				result.warnings.push(`plantel ${team.slug}: ${w}`);

			const w = await withTransaction(pool, (client) =>
				applyRoster(client, snapshot.players, {
					leagueId: target.leagueId,
					seasonId,
					teamId: team.id,
					teamExtId: team.external_id,
					today,
				}),
			);
			result.teamsWritten++;
			result.inserted += w.playersInserted;
			result.updated += w.playersUpdated;
			result.left += w.left;
			result.moved += w.moved;
			log(
				`plantel ${team.slug}: ${snapshot.players.length} jugadores, +${w.playersInserted} ~${w.playersUpdated} bajas ${w.left}`,
			);
		} catch (e) {
			// Validacion (zod) o escritura: la transaccion del equipo ya hizo ROLLBACK.
			const issues = e instanceof SourceError ? e.issues : [];
			const raw2 = e instanceof SourceError ? e.raw : undefined;
			const file =
				raw2 !== undefined
					? saveArtifact(
							`espn-roster-${team.external_id}`,
							raw2,
							deps.artifactsDir,
						)
					: undefined;
			await omit(
				team,
				[describe(e), ...issues].join("; "),
				{ error: describe(e), issues, artifact: file },
				true,
			);
		}
	}

	result.warnings.unshift(
		`plantel: ${result.teamsWritten}/${result.teamsTotal} equipos, +${result.inserted} jugadores nuevos, ~${result.updated} actualizados, ${result.left} bajas (${result.moved} pases), ${result.teamsOmitted} omitidos`,
	);
	return result;
}
