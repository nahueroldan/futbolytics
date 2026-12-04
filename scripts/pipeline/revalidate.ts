import { buildRevalidateBody } from "../../lib/revalidate-tags";

export interface NotifyRevalidateDeps {
	env: Record<string, string | undefined>;
	fetchImpl?: typeof fetch;
}

export interface NotifyRevalidateChanges {
	/** Clave de catalogo de la competencia sincronizada (`ar/liga-profesional`). */
	competition: string;
	inserted: number;
	updated: number;
}

function describe(e: unknown): string {
	return e instanceof Error ? e.message : String(e);
}

/**
 * Avisa al sitio que hubo cambios, solo si los hubo (y si hay `SITE_URL` y
 * `REVALIDATE_SECRET`). Manda los tags `comp:<clave>` de la competencia y `teams`
 * si se insertaron partidos (pueden sumar equipos a la temporada). Si el sitio
 * responde error (deploy viejo que no entiende el body) reintenta UNA vez sin
 * body, que equivale a la invalidacion global de siempre; un 401/403 no se
 * reintenta (el secreto no cambia). Nunca lanza: deja un warning.
 */
export async function notifyRevalidate(
	deps: NotifyRevalidateDeps,
	warnings: string[],
	changes: NotifyRevalidateChanges,
): Promise<void> {
	const secret = deps.env.REVALIDATE_SECRET;
	const site = deps.env.SITE_URL;
	const body = buildRevalidateBody({
		competitions:
			changes.inserted + changes.updated > 0 ? [changes.competition] : [],
		teamsChanged: changes.inserted > 0,
	});
	if (!secret || !site || !body) return;
	const url = `${site.replace(/\/$/, "")}/api/revalidate`;
	const doFetch = deps.fetchImpl ?? fetch;
	const post = (payload?: object) =>
		doFetch(url, {
			method: "POST",
			headers: {
				"x-revalidate-secret": secret,
				...(payload ? { "content-type": "application/json" } : {}),
			},
			...(payload ? { body: JSON.stringify(payload) } : {}),
			signal: AbortSignal.timeout(15_000),
		});
	try {
		const res = await post(body);
		if (res.ok) return;
		if (res.status === 401 || res.status === 403) {
			warnings.push(`revalidate: HTTP ${res.status}`);
			return;
		}
		const retry = await post();
		if (!retry.ok)
			warnings.push(
				`revalidate: HTTP ${res.status} con tags y ${retry.status} sin body`,
			);
	} catch (e) {
		warnings.push(`revalidate: ${describe(e)}`);
	}
}
