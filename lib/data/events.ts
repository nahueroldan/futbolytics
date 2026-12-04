import { DEFAULT_COMPETITION_KEY } from "@/lib/competitions";
import { hashIds, readCachedByComp } from "./cache";
import { query } from "./query";
import type { MatchEvent, MatchEventsByFixture } from "./types";

interface Raw {
	id: string;
	fixture_id: string;
	team_id: string;
	type: MatchEvent["type"];
	minute: number;
	minute_extra: number | null;
	player_name: string | null;
	jersey: number | null;
}

/**
 * Goles y tarjetas de una lista de partidos en UN solo query (sin N+1),
 * cronologicos. Los partidos sin eventos no aparecen en el resultado. Si la base
 * no responde devuelve `{}`: la tarjeta muestra "sin detalle", no inventa nada.
 */
export async function getMatchEvents(
	fixtureIds: string[],
	compKey: string = DEFAULT_COMPETITION_KEY,
): Promise<MatchEventsByFixture> {
	if (fixtureIds.length === 0) return {};
	return readCachedByComp("match-events", compKey, [hashIds(fixtureIds)], () =>
		loadMatchEvents(fixtureIds),
	);
}

async function loadMatchEvents(
	fixtureIds: string[],
): Promise<MatchEventsByFixture> {
	const { data } = await query<Raw>(
		`SELECT e.id, e.fixture_id, e.team_id, e.type, e.minute, e.minute_extra,
		        e.player_name, e.jersey
		   FROM match_events e
		  WHERE e.fixture_id = ANY($1::uuid[])
		    AND e.type IN ('goal', 'penalty_goal', 'own_goal', 'yellow_card', 'red_card')
		  ORDER BY e.fixture_id, e.minute, COALESCE(e.minute_extra, 0), e.seq`,
		[fixtureIds],
	);
	const out: MatchEventsByFixture = {};
	for (const r of data ?? []) {
		const list = out[r.fixture_id] ?? [];
		out[r.fixture_id] = list;
		list.push({
			id: r.id,
			fixtureId: r.fixture_id,
			teamId: r.team_id,
			type: r.type,
			minute: r.minute,
			minuteExtra: r.minute_extra,
			playerName: r.player_name,
			jersey: r.jersey,
		});
	}
	return out;
}
